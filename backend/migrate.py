import argparse

from sqlalchemy import inspect, select, text, update
from sqlalchemy.engine import Engine
from sqlalchemy.schema import CreateColumn

from backend.models import Base, Run, User, area_cells_of

ADDED_COLUMNS = {
    "runs": (Run, ("title", "note", "source", "speed_samples", "area_cells")),
    "users": (User, ("territory_cleared_at", "territory_seen_at")),
}
BACKFILL_BATCH = 200


def migrate(engine: Engine) -> None:
    if engine.dialect.name not in {"postgresql", "sqlite"}:
        raise RuntimeError("Migration supports PostgreSQL and SQLite only")
    with engine.begin() as connection:
        if engine.dialect.name == "postgresql":
            connection.execute(text("SELECT pg_advisory_xact_lock(843810410)"))
        had_owners = inspect(connection).has_table("territory_owners")
        Base.metadata.create_all(connection)
        for table, (model, names) in ADDED_COLUMNS.items():
            columns = {column["name"] for column in inspect(connection).get_columns(table)}
            for name in names:
                if name in columns:
                    continue
                definition = str(
                    CreateColumn(model.__table__.c[name]).compile(dialect=engine.dialect)
                )
                if name == "source":
                    definition += (
                        " CONSTRAINT ck_runs_source CHECK (source IN ('gps', 'demo', 'legacy'))"
                    )
                connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {definition}"))
        for index in Run.__table__.indexes:
            index.create(connection, checkfirst=True)
        if not had_owners:
            from backend.territory import seed_owners

            seed_owners(connection)
        _backfill_area_cells(connection)


def _backfill_area_cells(connection) -> None:
    while True:
        rows = connection.execute(
            select(Run.id, Run.path).where(Run.area_cells.is_(None)).limit(BACKFILL_BATCH)
        ).all()
        if not rows:
            return
        for run_id, path in rows:
            connection.execute(update(Run).where(Run.id == run_id).values(area_cells=area_cells_of(path)))


def main() -> None:
    argparse.ArgumentParser(description=__doc__).parse_args()
    from backend.database import engine

    if engine is None:
        raise RuntimeError("DATABASE_URL 설정 필요.")
    try:
        migrate(engine)
        print("스키마 준비 완료: 계정·기존 기록 유지")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
