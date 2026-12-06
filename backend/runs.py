# 담당: 서솔빈
"""Owner-only record API.

POST accepts an optional UUID id: a new record returns 201, an owner retry returns
the saved record with 200 without overwriting it, and another owner's id returns
a generic 409. Missing ids remain server-generated for older clients.
Title/note default to '오늘의 러닝'/''; source defaults to gps and speed_samples to
[]. PATCH accepts only title/note and preserves omitted fields. DELETE removes the
owner's record and gives the cells it took back to the runner who held them before.
Speed samples contain finite, nonnegative elapsed_s/mps, ordered within duration_s.

Clients report their own distance and times, so a new record must agree with itself:
it cannot start or end in the future, its moving time fits between start and end, its
distance is not longer than its path, and its average speed stays within running speed.
"""

from datetime import datetime, timedelta, timezone
from typing import Annotated
from uuid import UUID

import h3
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from backend.auth import CurrentSession, Db
from backend.models import Run, User
from backend.schemas import RunCreate, RunPatch, RunResponse
from backend.territory import claim_run, is_claimable, release_run

router = APIRouter(prefix="/api/runs", tags=["러닝 기록"])


def run_clock() -> datetime:
    """기록 시각을 견줄 서버의 지금 시각. 테스트가 바꿔 끼울 수 있게 의존성으로 둡니다."""
    return datetime.now(timezone.utc)


# 기기 시계가 조금 빠른 정도는 받아 줍니다.
CLOCK_SKEW = timedelta(minutes=10)
# 일시정지를 빼고 잰 활동 시간은 시작~종료 사이에 들어와야 합니다(초 단위 반올림 여유).
DURATION_SLACK_S = 60
# 앱은 경로 점 사이를 이은 거리만 더하므로 거리는 경로 길이를 넘지 않습니다. 긴 기록은 경로 점을 솎아 올려 조금 짧아질 수 있어 여유를 둡니다.
PATH_SLACK_RATIO = 1.25
PATH_SLACK_M = 100
# 앱(tracking.ts MAX_SPEED_MPS)이 이보다 빠른 구간은 GPS 튐으로 버립니다.
MAX_AVG_SPEED_MPS = 10


def path_length_m(path: list[tuple[float, float]]) -> float:
    return sum(h3.great_circle_distance(a, b, unit="m") for a, b in zip(path, path[1:]))


def check_plausible(data: RunCreate, now: datetime) -> None:
    """앱이 보낸 거리·시각이 서로, 그리고 경로와 맞는지 봅니다. 맞지 않으면 422."""
    def reject(detail: str):
        raise HTTPException(status_code=422, detail=detail)

    if data.started_at > now + CLOCK_SKEW or data.ended_at > now + CLOCK_SKEW:
        reject("기록 시각이 지금보다 늦어요. 휴대폰 시간을 확인해 주세요.")
    if data.duration_s > (data.ended_at - data.started_at).total_seconds() + DURATION_SLACK_S:
        reject("러닝 시간이 시작·종료 시각과 맞지 않아요.")
    if data.distance_m > path_length_m(data.path) * PATH_SLACK_RATIO + PATH_SLACK_M:
        reject("거리가 지나간 경로보다 길어요.")
    if data.distance_m > data.duration_s * MAX_AVG_SPEED_MPS + PATH_SLACK_M:
        reject("평균 속도가 달리기로 보기에 너무 빨라요.")


def retry_response(run: Run, user_id: str, response: Response) -> Run:
    if run.user_id != user_id:
        raise HTTPException(status_code=409, detail="다른 계정에 이미 저장된 기록이에요.")
    response.status_code = 200
    return run


@router.post("", response_model=RunResponse, status_code=201)
def create_run(
    data: RunCreate,
    response: Response,
    db: Db,
    session: CurrentSession,
    now: Annotated[datetime, Depends(run_clock)],
):
    run_id = str(data.id) if data.id is not None else None
    if run_id is not None:
        existing = db.get(Run, run_id)
        if existing is not None:
            return retry_response(existing, session.user_id, response)
    check_plausible(data, now)
    fields = data.model_dump(exclude={"id"})
    run = Run(user_id=session.user_id, **fields)
    if run_id is not None:
        run.id = run_id
    db.add(run)
    try:
        # 기록과 영토를 한 트랜잭션으로 저장해 둘이 어긋나지 않게 합니다.
        db.flush()
        claim_run(db, run)
        db.commit()
    except IntegrityError:
        db.rollback()
        # A simultaneous retry can win between the initial read and INSERT.
        existing = db.get(Run, run_id) if run_id is not None else None
        if existing is None:
            raise
        return retry_response(existing, session.user_id, response)
    db.refresh(run)
    return run


@router.get("", response_model=list[RunResponse])
def list_runs(db: Db, session: CurrentSession):
    return db.scalars(
        select(Run)
        .where(Run.user_id == session.user_id)
        .order_by(Run.started_at.desc(), Run.id.desc())
    ).all()


@router.get("/{run_id}", response_model=RunResponse)
def get_run(run_id: UUID, db: Db, session: CurrentSession):
    run = db.get(Run, str(run_id))
    if run is None or run.user_id != session.user_id:
        raise HTTPException(status_code=404, detail="기록을 찾을 수 없어요.")
    return run


@router.patch("/{run_id}", response_model=RunResponse)
def patch_run(run_id: UUID, data: RunPatch, db: Db, session: CurrentSession):
    run = get_run(run_id, db, session)
    for name, value in data.model_dump(exclude_unset=True).items():
        setattr(run, name, value)
    db.commit()
    db.refresh(run)
    return run


@router.delete("/{run_id}", status_code=204)
def delete_run(run_id: UUID, db: Db, session: CurrentSession):
    run = get_run(run_id, db, session)
    cleared_at = db.scalar(select(User.territory_cleared_at).where(User.id == run.user_id))
    owned_cells = is_claimable(run, cleared_at)
    db.delete(run)
    db.flush()
    # 이 러닝으로 차지한 칸은 남은 러닝 기준으로 주인을 다시 정합니다(빼앗았던 칸은 이전 주인에게).
    if owned_cells:
        release_run(db, run)
    db.commit()
