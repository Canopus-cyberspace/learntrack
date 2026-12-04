from __future__ import annotations

from datetime import datetime, timezone


def utc_now_naive() -> datetime:
    """返回适合当前 SQLite DateTime 列的 UTC naive 时间。"""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_api_iso(dt: datetime | None) -> str | None:
    """SQLite 存的是 UTC naive 时间，序列化时标明 Z 供前端正确换算本地时区。"""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
