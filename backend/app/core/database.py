from sqlalchemy import event, text

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

_engine_options = {"echo": settings.DEBUG}
if settings.DATABASE_URL.startswith("sqlite"):
    _engine_options["connect_args"] = {"timeout": 30}

engine = create_async_engine(settings.DATABASE_URL, **_engine_options)


if settings.DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine.sync_engine, "connect")
    def _configure_sqlite(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=30000")
        cursor.close()
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def init_db() -> None:
    import app.models.models  # noqa: F401

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await _migrate_sessions_course(conn)


async def _migrate_sessions_course(conn) -> None:
    """为已有 SQLite 库补充 sessions.course 列。"""
    result = await conn.execute(text("PRAGMA table_info(sessions)"))
    cols = [row[1] for row in result.fetchall()]
    if "course" not in cols:
        await conn.execute(
            text("ALTER TABLE sessions ADD COLUMN course VARCHAR(100) DEFAULT '数据结构'")
        )


async def get_db():
    async with async_session() as session:
        yield session
