import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

BACKEND_DIR = Path(__file__).resolve().parent
DB_PATH = BACKEND_DIR / "history.db"


def get_connection(db_path: Path = DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Path = DB_PATH) -> None:
    with get_connection(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS analysis_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                query TEXT NOT NULL,
                is_sqli INTEGER NOT NULL,
                label TEXT NOT NULL,
                ml_label TEXT NOT NULL DEFAULT 'Güvenli',
                decision_source TEXT NOT NULL DEFAULT 'model',
                confidence REAL NOT NULL,
                sqli_probability REAL NOT NULL,
                risk_score REAL NOT NULL,
                danger_level TEXT NOT NULL,
                summary_message TEXT NOT NULL,
                suspicious_elements TEXT NOT NULL,
                processing_time_ms REAL NOT NULL,
                model_name TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        # Mevcut veritabanları için geriye dönük sütun migrasyonu
        existing_cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(analysis_history)").fetchall()
        }
        if "ml_label" not in existing_cols:
            conn.execute("ALTER TABLE analysis_history ADD COLUMN ml_label TEXT NOT NULL DEFAULT 'Güvenli'")
        if "decision_source" not in existing_cols:
            conn.execute("ALTER TABLE analysis_history ADD COLUMN decision_source TEXT NOT NULL DEFAULT 'model'")

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_history_is_sqli ON analysis_history (is_sqli)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_history_created_at ON analysis_history (created_at)"
        )
        conn.commit()


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    keys = row.keys()
    return {
        "id": int(row["id"]),
        "query": row["query"],
        "is_sqli": bool(row["is_sqli"]),
        "label": row["label"],
        "ml_label": row["ml_label"] if "ml_label" in keys else row["label"],
        "decision_source": row["decision_source"] if "decision_source" in keys else "model",
        "confidence": float(row["confidence"]),
        "sqli_probability": float(row["sqli_probability"]),
        "risk_score": float(row["risk_score"]),
        "danger_level": row["danger_level"],
        "summary_message": row["summary_message"],
        "suspicious_elements": json.loads(row["suspicious_elements"]),
        "processing_time_ms": float(row["processing_time_ms"]),
        "model_name": row["model_name"],
        "created_at": row["created_at"],
    }


def insert_history(record: dict[str, Any], db_path: Path = DB_PATH) -> dict[str, Any]:
    created_at = record.get("created_at") or datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")
    suspicious_json = json.dumps(record.get("suspicious_elements", []), ensure_ascii=False)

    with get_connection(db_path) as conn:
        cursor = conn.execute(
            """
            INSERT INTO analysis_history (
                query, is_sqli, label, ml_label, decision_source,
                confidence, sqli_probability, risk_score,
                danger_level, summary_message, suspicious_elements,
                processing_time_ms, model_name, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["query"],
                1 if record["is_sqli"] else 0,
                record["label"],
                record.get("ml_label", record["label"]),
                record.get("decision_source", "model"),
                float(record["confidence"]),
                float(record["sqli_probability"]),
                float(record["risk_score"]),
                record["danger_level"],
                record["summary_message"],
                suspicious_json,
                float(record["processing_time_ms"]),
                record["model_name"],
                created_at,
            ),
        )
        new_id = cursor.lastrowid
        conn.commit()
        row = conn.execute(
            "SELECT * FROM analysis_history WHERE id = ?", (new_id,)
        ).fetchone()
    return _row_to_dict(row)


def list_history(
    search: Optional[str] = None,
    filter_type: str = "all",
    limit: int = 100,
    db_path: Path = DB_PATH,
) -> dict[str, Any]:
    with get_connection(db_path) as conn:
        counts_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN is_sqli = 1 THEN 1 ELSE 0 END) AS sqli_count,
                SUM(CASE WHEN is_sqli = 0 THEN 1 ELSE 0 END) AS safe_count
            FROM analysis_history
            """
        ).fetchone()

        total = int(counts_row["total"] or 0)
        sqli_count = int(counts_row["sqli_count"] or 0)
        safe_count = int(counts_row["safe_count"] or 0)

        where_clauses = []
        params: list[Any] = []

        if filter_type == "sqli":
            where_clauses.append("is_sqli = 1")
        elif filter_type == "safe":
            where_clauses.append("is_sqli = 0")

        if search and search.strip():
            where_clauses.append("LOWER(query) LIKE ?")
            params.append(f"%{search.strip().lower()}%")

        sql = "SELECT * FROM analysis_history"
        if where_clauses:
            sql += " WHERE " + " AND ".join(where_clauses)
        sql += " ORDER BY id DESC LIMIT ?"
        params.append(limit)

        rows = conn.execute(sql, params).fetchall()
        items = [_row_to_dict(r) for r in rows]

    return {
        "total": total,
        "filtered_count": len(items),
        "sqli_count": sqli_count,
        "safe_count": safe_count,
        "items": items,
    }


def clear_history(db_path: Path = DB_PATH) -> int:
    with get_connection(db_path) as conn:
        cursor = conn.execute("DELETE FROM analysis_history")
        deleted = cursor.rowcount
        conn.commit()
    return int(deleted)


def count_history(db_path: Path = DB_PATH) -> int:
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM analysis_history").fetchone()
    return int(row["cnt"] or 0)
