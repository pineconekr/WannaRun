"""전국 영토 현황판.

지금 주인이 있는 칸을 지역(backend/regions.py, 가장 가까운 기준점 어림값)과 H3 해상도 6 칸으로 묶어 셉니다.
모두에게 같은 집계는 프로세스 안에 BOARD_TTL_S초 동안 담아 두고, 칸 주인이 바뀐 트랜잭션이 commit되면 버립니다.
로그인한 러너의 몫(mine)은 담아 둔 사용자별 칸 수에서 요청마다 꺼냅니다. 로그인하지 않으면 1등 러너 이름을 숨깁니다.
"""

import threading
import time
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone

import h3
from fastapi import APIRouter
from sqlalchemy import event, select
from sqlalchemy.orm import Session

from backend.auth import Db, OptionalSession
from backend.models import TerritoryOwner, User
from backend.regions import REGIONS, Region, region_of
from backend.schemas import BoardHex, BoardLeader, BoardRegion, TerritoryBoardResponse

BOARD_TTL_S = 60
HEX_RESOLUTION = 6
# 지역을 정할 때 좌표를 이 크기(도, 약 500m) 격자로 묶어 같은 격자의 칸은 한 번만 계산합니다.
REGION_GRID = 200

router = APIRouter(prefix="/api/territory", tags=["영토"])


@dataclass
class _RegionTotals:
    cells: int = 0
    owners: Counter = field(default_factory=Counter)


@dataclass
class _Board:
    updated_at: datetime
    expires: float
    generation: int
    total_cells: int
    runners: int
    # 칸 수 내림차순(같으면 regions.py 순서)인 (지역, 칸 수, 러너 수, 1등).
    regions: list[tuple[Region, int, int, BoardLeader | None]]
    hexes: list[tuple[str, int]]
    mine_regions: dict[str, Counter]
    mine_hexes: dict[str, Counter]


_cache: _Board | None = None
_generation = 0
_lock = threading.Lock()
_build_lock = threading.Lock()
_DIRTY = "territory_board_dirty"


def invalidate_board() -> None:
    global _cache, _generation
    with _lock:
        _generation += 1
        _cache = None


def mark_board_dirty(db: Session) -> None:
    """칸 주인이 바뀐 세션에 표시해 두면 commit한 뒤 현황판을 다시 셉니다."""
    db.info[_DIRTY] = True


@event.listens_for(Session, "after_commit")
def _invalidate_after_commit(session: Session) -> None:
    if session.info.pop(_DIRTY, False):
        invalidate_board()


@event.listens_for(Session, "after_rollback")
def _forget_after_rollback(session: Session) -> None:
    session.info.pop(_DIRTY, None)


def _build(db: Session, generation: int) -> _Board:
    regions: dict[str, _RegionTotals] = {region.id: _RegionTotals() for region in REGIONS}
    hexes: Counter = Counter()
    mine_regions: dict[str, Counter] = {}
    mine_hexes: dict[str, Counter] = {}
    region_memo: dict[tuple[int, int], Region] = {}
    total = 0
    rows = db.execute(select(TerritoryOwner.cell_id, TerritoryOwner.user_id, TerritoryOwner.lat, TerritoryOwner.lng))
    for cell_id, user_id, lat, lng in rows:
        total += 1
        key = (round(lat * REGION_GRID), round(lng * REGION_GRID))
        region = region_memo.get(key)
        if region is None:
            region = region_memo[key] = region_of(key[0] / REGION_GRID, key[1] / REGION_GRID)
        totals = regions[region.id]
        totals.cells += 1
        totals.owners[user_id] += 1
        parent = h3.cell_to_parent(cell_id, HEX_RESOLUTION)
        hexes[parent] += 1
        mine_regions.setdefault(user_id, Counter())[region.id] += 1
        mine_hexes.setdefault(user_id, Counter())[parent] += 1
    # 1등: 칸이 가장 많은 러너(같으면 사용자 ID 순).
    leaders = {
        region_id: min(totals.owners.items(), key=lambda item: (-item[1], item[0]))
        for region_id, totals in regions.items() if totals.cells
    }
    names = dict(db.execute(
        select(User.id, User.username).where(User.id.in_({user_id for user_id, _ in leaders.values()}))
    ).tuples().all()) if leaders else {}
    summary = []
    for region in REGIONS:
        totals = regions[region.id]
        leader = None
        if region.id in leaders:
            user_id, cells = leaders[region.id]
            leader = BoardLeader(username=names[user_id], cells=cells, share=round(cells / totals.cells, 4))
        summary.append((region, totals.cells, len(totals.owners), leader))
    summary.sort(key=lambda entry: -entry[1])
    return _Board(
        updated_at=datetime.now(timezone.utc),
        expires=time.monotonic() + BOARD_TTL_S,
        generation=generation,
        total_cells=total,
        runners=len(mine_regions),
        regions=summary,
        hexes=sorted(hexes.items(), key=lambda item: (-item[1], item[0])),
        mine_regions=mine_regions,
        mine_hexes=mine_hexes,
    )


def _fresh(board: _Board | None) -> bool:
    return board is not None and board.generation == _generation and board.expires > time.monotonic()


def board(db: Session) -> _Board:
    global _cache
    current = _cache
    if _fresh(current):
        return current
    # 만료되면 한 요청만 다시 셉니다. 기다린 요청은 그 결과를 씁니다.
    with _build_lock:
        current = _cache
        if _fresh(current):
            return current
        generation = _generation
        built = _build(db, generation)
        with _lock:
            # 세는 사이에 주인이 바뀌었으면 담아 두지 않습니다.
            if generation == _generation:
                _cache = built
        return built


@router.get("/board", response_model=TerritoryBoardResponse)
def get_board(db: Db, session: OptionalSession):
    """전국 지역별 영토 현황. 로그인하면 지역 1등 러너와 내 칸 수를 함께 돌려줍니다."""
    data = board(db)
    user_id = session.user_id if session is not None else None
    mine_regions = data.mine_regions.get(user_id, Counter()) if user_id else Counter()
    mine_hexes = data.mine_hexes.get(user_id, Counter()) if user_id else Counter()
    return TerritoryBoardResponse(
        updated_at=data.updated_at,
        total_cells=data.total_cells,
        runners=data.runners,
        regions=[
            BoardRegion(
                id=region.id, name=region.name, cells=cells, runners=runners,
                leader=leader if user_id else None, mine=mine_regions[region.id],
            )
            for region, cells, runners, leader in data.regions
        ],
        hexes=[BoardHex(h3=cell, cells=cells, mine=mine_hexes[cell]) for cell, cells in data.hexes],
    )
