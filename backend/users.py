# 담당: 서솔빈
# 내 정보 조회 · 러너 활동 지역

from collections import Counter

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from backend.auth import CurrentSession, Db
from backend.models import Run, User
from backend.schemas import ActivityArea, ActivityAreas, PersonalStats, UserResponse

router = APIRouter(prefix="/api/users", tags=["사용자"])


def current_user(db: Db, session: CurrentSession) -> User:
    user = db.get(User, session.user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="로그인이 필요해요. 다시 로그인해 주세요.")
    return user


@router.get("/me", response_model=UserResponse)
def get_me(db: Db, session: CurrentSession):
    return current_user(db, session)


@router.get("/me/stats", response_model=PersonalStats)
def get_my_stats(db: Db, session: CurrentSession):
    totals = db.execute(
        select(
            func.coalesce(func.sum(Run.distance_m), 0).label("total_distance_m"),
            func.coalesce(func.sum(Run.duration_s), 0).label("total_duration_s"),
            func.count(Run.id).label("run_count"),
        ).where(
            Run.user_id == session.user_id,
            Run.source == "gps",
            Run.distance_m > 0,
            Run.duration_s > 0,
        )
    ).mappings().one()
    return totals


@router.get("/{user_id}/areas", response_model=ActivityAreas)
def get_activity_areas(user_id: str, db: Db, session: CurrentSession):
    """랭킹에 집계되는 GPS 러닝이 지나간 지역을 약 2km 격자로 뭉뚱그려 돌려줍니다. 경로는 공개하지 않습니다.

    격자 칸은 저장할 때 계산해 둔 Run.area_cells를 읽어, 경로 전체를 불러오지 않습니다.
    """
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="러너를 찾을 수 없어요.")
    runs_per_cell = Counter(
        (lat, lng)
        for cells in db.scalars(
            select(Run.area_cells).where(
                Run.user_id == user_id,
                Run.source == "gps",
                Run.distance_m > 0,
                Run.duration_s > 0,
            )
        )
        for lat, lng in cells or []
    )
    return ActivityAreas(
        username=user.username,
        areas=[ActivityArea(lat=lat, lng=lng, runs=runs) for (lat, lng), runs in sorted(runs_per_cell.items())],
    )
