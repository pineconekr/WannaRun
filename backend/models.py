import math
import uuid
from datetime import datetime

from sqlalchemy import JSON, CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, String, event, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

AREA_GRID_DEG = 0.02


def area_center(value: float) -> float:
    return round((math.floor(value / AREA_GRID_DEG) + 0.5) * AREA_GRID_DEG, 4)


def area_cells_of(path: list | None) -> list[list[float]]:
    return [list(cell) for cell in sorted({(area_center(lat), area_center(lng)) for lat, lng in path or []})]


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    username: Mapped[str] = mapped_column(String(20), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    territory_cleared_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), default=None
    )
    territory_seen_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), default=None
    )


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    expires_at: Mapped[float] = mapped_column(Float)


class TerritoryCell(Base):

    __tablename__ = "territory_cells"

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    cell_id: Mapped[str] = mapped_column(String(15), primary_key=True)
    first_run_id: Mapped[str | None] = mapped_column(
        ForeignKey("runs.id", ondelete="SET NULL"), default=None
    )
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class TerritoryOwner(Base):

    __tablename__ = "territory_owners"
    __table_args__ = (
        Index("ix_territory_owners_user", "user_id"),
        Index("ix_territory_owners_lat_lng", "lat", "lng"),
    )

    cell_id: Mapped[str] = mapped_column(String(15), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    run_id: Mapped[str | None] = mapped_column(
        ForeignKey("runs.id", ondelete="SET NULL"), default=None
    )
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)


class Run(Base):
    __tablename__ = "runs"
    __table_args__ = (
        CheckConstraint("source IN ('gps', 'demo', 'legacy')", name="ck_runs_source"),
        Index("ix_runs_owner_started", "user_id", "started_at", "id"),
        Index(
            "ix_runs_rankable_started",
            "started_at",
            "user_id",
            postgresql_where=text("source = 'gps' AND distance_m > 0 AND duration_s > 0"),
            sqlite_where=text("source = 'gps' AND distance_m > 0 AND duration_s > 0"),
        ),
    )

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    distance_m: Mapped[float] = mapped_column(Float)
    duration_s: Mapped[int] = mapped_column(Integer)
    path: Mapped[list] = mapped_column(JSON)
    title: Mapped[str] = mapped_column(
        String(120), default="오늘의 러닝", server_default="오늘의 러닝"
    )
    note: Mapped[str] = mapped_column(String(2000), default="", server_default="")
    source: Mapped[str] = mapped_column(
        String(6), default="gps", server_default="legacy"
    )
    speed_samples: Mapped[list] = mapped_column(
        JSON, default=list, server_default=text("'[]'")
    )
    area_cells: Mapped[list | None] = mapped_column(JSON(none_as_null=True), default=None)


@event.listens_for(Run, "before_insert")
def _fill_area_cells(mapper, connection, run: Run) -> None:
    if run.area_cells is None:
        run.area_cells = area_cells_of(run.path)
