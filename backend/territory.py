import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Annotated, Protocol

import h3
from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import and_, delete, func, or_, select, update
from sqlalchemy.orm import Session

from backend.auth import CurrentSession, Db
from backend.board import mark_board_dirty
from backend.models import Run, TerritoryCell, TerritoryOwner, User
from backend.rules import H3_RESOLUTION, MAX_AREA_SPAN_DEG, MAX_GAP_METERS, MIN_CLAIM_METERS
from backend.schemas import TerritoryAreaResponse, TerritoryRaidCell, TerritoryRaidsResponse, TerritoryResponse

INSERT_CHUNK = 500
MAX_AREA_CELLS = 5000
AREA_PAD_DEG = 0.001
RAIDS_DEFAULT_WINDOW = timedelta(days=7)
RAIDS_LIMIT = 400
INTERPOLATION_STEPS_PER_EDGE = 4

router = APIRouter(prefix="/api/users/me/territory", tags=["영토"])
area_router = APIRouter(prefix="/api/territory", tags=["영토"])


class Executor(Protocol):

    def execute(self, statement, *args, **kwargs): ...


def cells_between(start: Sequence[float], end: Sequence[float]) -> list[str]:
    step_m = h3.average_hexagon_edge_length(H3_RESOLUTION, unit="m") / INTERPOLATION_STEPS_PER_EDGE
    steps = max(1, math.ceil(h3.great_circle_distance(tuple(start), tuple(end), unit="m") / step_m))
    cells: dict[str, None] = {}
    for index in range(steps + 1):
        cells.setdefault(h3.latlng_to_cell(
            start[0] + (end[0] - start[0]) * index / steps,
            start[1] + (end[1] - start[1]) * index / steps,
            H3_RESOLUTION,
        ))
    return list(cells)


def cells_along(path: Sequence[Sequence[float]]) -> list[str]:
    cells: dict[str, None] = {}
    previous: str | None = None
    previous_point: tuple[float, float] | None = None
    for lat, lng in path:
        current = h3.latlng_to_cell(lat, lng, H3_RESOLUTION)
        if previous is None or previous == current:
            cells.setdefault(current)
        else:
            cells.setdefault(previous)
            between = [current]
            if h3.great_circle_distance(previous_point, (lat, lng), unit="m") <= MAX_GAP_METERS:
                try:
                    between = h3.grid_path_cells(previous, current)
                except h3.H3BaseException:
                    between = cells_between(previous_point, (lat, lng))
            for cell in between:
                cells.setdefault(cell)
        previous, previous_point = current, (lat, lng)
    return list(cells)


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def is_claimable(run: Run, cleared_at: datetime | None = None) -> bool:
    if run.source != "gps" or run.distance_m < MIN_CLAIM_METERS or run.duration_s <= 0:
        return False
    return cleared_at is None or _utc(run.started_at) >= _utc(cleared_at)


def _insert(db: Session):
    if db.get_bind().dialect.name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        from sqlalchemy.dialects.sqlite import insert
    return insert


def _chunks[T](rows: list[T]) -> Iterable[list[T]]:
    for start in range(0, len(rows), INSERT_CHUNK):
        yield rows[start : start + INSERT_CHUNK]


def _owner_row(cell: str, user_id: str, run_id: str | None, captured_at: datetime) -> dict:
    lat, lng = h3.cell_to_latlng(cell)
    return {"cell_id": cell, "user_id": user_id, "run_id": run_id, "captured_at": captured_at, "lat": lat, "lng": lng}


@dataclass
class Claim:

    added: int = 0
    stolen: int = 0


def claim_run(db: Session, run: Run) -> Claim:
    cleared_at = db.scalar(select(User.territory_cleared_at).where(User.id == run.user_id))
    if not is_claimable(run, cleared_at):
        return Claim()
    cells = cells_along(run.path or [])
    if not cells:
        return Claim()
    insert = _insert(db)
    before: dict[str, str] = {}
    for ids in _chunks(cells):
        before.update(db.execute(
            select(TerritoryOwner.cell_id, TerritoryOwner.user_id).where(TerritoryOwner.cell_id.in_(ids))
        ).tuples().all())
        db.execute(insert(TerritoryCell).values([
            {"user_id": run.user_id, "cell_id": cell, "first_run_id": run.id, "captured_at": run.started_at} for cell in ids
        ]).on_conflict_do_nothing())
    for chunk in _chunks([_owner_row(cell, run.user_id, run.id, run.started_at) for cell in cells]):
        statement = insert(TerritoryOwner).values(chunk)
        new = statement.excluded
        db.execute(statement.on_conflict_do_update(
            index_elements=[TerritoryOwner.cell_id],
            set_={"user_id": new.user_id, "run_id": new.run_id, "captured_at": new.captured_at},
            where=or_(
                TerritoryOwner.captured_at < new.captured_at,
                and_(
                    TerritoryOwner.captured_at == new.captured_at,
                    or_(TerritoryOwner.run_id.is_(None), TerritoryOwner.run_id < new.run_id),
                ),
            ),
        ))
    owned: set[str] = set()
    for ids in _chunks(cells):
        owned.update(db.scalars(
            select(TerritoryOwner.cell_id).where(TerritoryOwner.cell_id.in_(ids), TerritoryOwner.user_id == run.user_id)
        ))
    added = [cell for cell in cells if cell in owned and before.get(cell) != run.user_id]
    if added:
        mark_board_dirty(db)
    return Claim(added=len(added), stolen=sum(1 for cell in added if cell in before))


@dataclass
class _Rebuild:
    visits: dict[tuple[str, str], dict] = field(default_factory=dict)
    owners: dict[str, dict] = field(default_factory=dict)


def _replay(
    executor: Executor,
    keep: set[tuple[str, str]] | None = None,
    cells: set[str] | None = None,
    users: set[str] | None = None,
) -> _Rebuild:
    cleared = dict(executor.execute(select(User.id, User.territory_cleared_at)).tuples().all())
    result = _Rebuild()
    query = select(Run.id, Run.user_id, Run.started_at, Run.distance_m, Run.duration_s, Run.source, Run.path)
    if users is not None:
        query = query.where(Run.user_id.in_(users))
    for run in executor.execute(query.order_by(Run.started_at, Run.id)):
        if not is_claimable(run, cleared.get(run.user_id)):
            continue
        for cell in cells_along(run.path or []):
            if (keep is not None and (run.user_id, cell) not in keep) or (cells is not None and cell not in cells):
                continue
            result.visits.setdefault((run.user_id, cell), {
                "user_id": run.user_id, "cell_id": cell, "first_run_id": run.id, "captured_at": run.started_at,
            })
            result.owners[cell] = _owner_row(cell, run.user_id, run.id, run.started_at)
    return result


def _write(executor: Executor, rebuilt: _Rebuild, visits: bool) -> None:
    if visits:
        for chunk in _chunks(list(rebuilt.visits.values())):
            executor.execute(TerritoryCell.__table__.insert(), chunk)
    for chunk in _chunks(list(rebuilt.owners.values())):
        executor.execute(TerritoryOwner.__table__.insert(), chunk)


def rebuild_all(db: Session) -> dict[str, int]:
    db.execute(delete(TerritoryOwner))
    db.execute(delete(TerritoryCell))
    mark_board_dirty(db)
    rebuilt = _replay(db)
    _write(db, rebuilt, visits=True)
    totals: dict[str, int] = {}
    for owner in rebuilt.owners.values():
        totals[owner["user_id"]] = totals.get(owner["user_id"], 0) + 1
    return totals


def seed_owners(executor: Executor) -> int:
    keep = set(executor.execute(select(TerritoryCell.user_id, TerritoryCell.cell_id)).tuples().all())
    if not keep:
        return 0
    rebuilt = _replay(executor, keep)
    _write(executor, rebuilt, visits=False)
    return len(rebuilt.owners)


def release_run(db: Session, run: Run) -> None:
    cells = set(cells_along(run.path or []))
    if not cells:
        return
    users = {run.user_id}
    for ids in _chunks(list(cells)):
        users.update(db.scalars(select(TerritoryCell.user_id).where(TerritoryCell.cell_id.in_(ids)).distinct()))
    rebuilt = _replay(db, cells=cells, users=users)
    for ids in _chunks(list(cells)):
        db.execute(delete(TerritoryOwner).where(TerritoryOwner.cell_id.in_(ids)))
        db.execute(delete(TerritoryCell).where(TerritoryCell.user_id == run.user_id, TerritoryCell.cell_id.in_(ids)))
    rebuilt.visits = {key: row for key, row in rebuilt.visits.items() if key[0] == run.user_id}
    _write(db, rebuilt, visits=True)
    mark_board_dirty(db)


def count_cells(db: Session, user_id: str) -> int:
    return db.scalar(select(func.count()).select_from(TerritoryOwner).where(TerritoryOwner.user_id == user_id)) or 0


def user_cells(db: Session, user_id: str) -> Iterable[str]:
    return db.scalars(
        select(TerritoryOwner.cell_id).where(TerritoryOwner.user_id == user_id)
        .order_by(TerritoryOwner.captured_at, TerritoryOwner.cell_id)
    )


def lost_cells(db: Session, user_id: str) -> int:
    return db.scalar(
        select(func.count()).select_from(TerritoryCell)
        .outerjoin(TerritoryOwner, TerritoryOwner.cell_id == TerritoryCell.cell_id)
        .where(TerritoryCell.user_id == user_id, or_(TerritoryOwner.user_id.is_(None), TerritoryOwner.user_id != user_id))
    ) or 0


@router.get("", response_model=TerritoryResponse)
def get_my_territory(db: Db, session: CurrentSession):
    cells = list(user_cells(db, session.user_id))
    return TerritoryResponse(resolution=H3_RESOLUTION, total=len(cells), cells=cells, lost=lost_cells(db, session.user_id))


@router.delete("", status_code=204)
def clear_my_territory(db: Db, session: CurrentSession):
    db.execute(delete(TerritoryOwner).where(TerritoryOwner.user_id == session.user_id))
    db.execute(delete(TerritoryCell).where(TerritoryCell.user_id == session.user_id))
    db.execute(update(User).where(User.id == session.user_id).values(territory_cleared_at=datetime.now(timezone.utc)))
    mark_board_dirty(db)
    db.commit()
    return Response(status_code=204)


@router.get("/raids", response_model=TerritoryRaidsResponse)
def get_raids(db: Db, session: CurrentSession):
    seen_at, cleared_at = db.execute(
        select(User.territory_seen_at, User.territory_cleared_at).where(User.id == session.user_id)
    ).one()
    since = _utc(seen_at) if seen_at is not None else None
    conditions = [
        TerritoryCell.user_id == session.user_id,
        TerritoryOwner.user_id != session.user_id,
        TerritoryOwner.captured_at > TerritoryCell.captured_at,
        TerritoryOwner.captured_at > (since or datetime.now(timezone.utc) - RAIDS_DEFAULT_WINDOW),
    ]
    if cleared_at is not None:
        conditions.append(TerritoryOwner.captured_at >= _utc(cleared_at))
    joined = TerritoryCell.__table__.join(TerritoryOwner.__table__, TerritoryOwner.cell_id == TerritoryCell.cell_id)
    total = db.scalar(select(func.count()).select_from(joined).where(*conditions)) or 0
    rows = db.execute(
        select(TerritoryOwner.cell_id, TerritoryOwner.captured_at, TerritoryOwner.lat, TerritoryOwner.lng)
        .select_from(joined).where(*conditions)
        .order_by(TerritoryOwner.captured_at, TerritoryOwner.cell_id).limit(RAIDS_LIMIT)
    ).tuples().all()
    return TerritoryRaidsResponse(since=since, total=total, cells=[
        TerritoryRaidCell(cell_id=cell_id, captured_at=_utc(captured_at), lat=lat, lng=lng)
        for cell_id, captured_at, lat, lng in rows
    ])


@router.post("/raids/seen", status_code=204)
def mark_raids_seen(db: Db, session: CurrentSession):
    db.execute(update(User).where(User.id == session.user_id).values(territory_seen_at=datetime.now(timezone.utc)))
    db.commit()
    return Response(status_code=204)


Lat = Annotated[float, Query(ge=-90, le=90, allow_inf_nan=False)]
Lng = Annotated[float, Query(ge=-180, le=180, allow_inf_nan=False)]


@area_router.get("", response_model=TerritoryAreaResponse)
def get_area(db: Db, session: CurrentSession, south: Lat, west: Lng, north: Lat, east: Lng):
    if south >= north or west >= east:
        raise HTTPException(status_code=422, detail="영역은 south < north, west < east여야 해요.")
    if north - south > MAX_AREA_SPAN_DEG or east - west > MAX_AREA_SPAN_DEG:
        raise HTTPException(status_code=422, detail="영역이 너무 넓어요. 지도를 더 확대해 주세요.")
    rows = db.execute(
        select(TerritoryOwner.cell_id, TerritoryOwner.user_id).where(
            TerritoryOwner.lat.between(south - AREA_PAD_DEG, north + AREA_PAD_DEG),
            TerritoryOwner.lng.between(west - AREA_PAD_DEG, east + AREA_PAD_DEG),
        ).order_by(TerritoryOwner.cell_id).limit(MAX_AREA_CELLS + 1)
    ).tuples().all()
    truncated = len(rows) > MAX_AREA_CELLS
    mine, others = [], []
    for cell, user_id in rows[:MAX_AREA_CELLS]:
        (mine if user_id == session.user_id else others).append(cell)
    return TerritoryAreaResponse(resolution=H3_RESOLUTION, mine=mine, others=others, truncated=truncated)
