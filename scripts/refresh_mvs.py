#!/usr/bin/env python3
"""
Refresh precomputed Materialized Views in strict 4-tier dependency order
and record per-view refresh timing & row counts into portfolio.mv_refresh_metadata.
By default, refreshes only the 14 NAV-dependent MVs (skipping allocation & audit MVs
which only change on holdings/transaction/mapping updates).
"""

import os
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
import psycopg2


def _resolve_db_url() -> str:
    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        env_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"
        )
        if os.path.exists(env_path):
            with open(env_path, "r") as f:
                for line in f:
                    if line.startswith("DATABASE_URL="):
                        db_url = line.strip().split("=", 1)[1].strip("\"'")
                        break
    if not db_url:
        return ""
    return re.sub(r"[?&]schema=[^&]*", "", db_url)

# Tier 1: Base NAV Materialized Views
NAV_TIER_1_MVS = [
    "mv_all_52w_range",
    "mv_all_latest_nav",
    "mv_all_rolling_summary",
    "mv_all_yoy_returns",
    "mv_all_rolling_series",
]

# Tier 2: Depend on Tier 1 MVs + NAV History
NAV_TIER_2_MVS = [
    "mv_all_trailing_returns",
    "mv_all_advanced_ratios",
    "mv_all_fy_performance",
    "mv_mf_holdings_metrics",
    "mv_zerodha_holdings_metrics",
    "mv_msfl_holdings_metrics",
    "mv_all_tax_harvesting_lots",
]

# Tier 2B: Unified holdings rollup (depends on source-specific holdings MVs)
NAV_TIER_2B_MVS = [
    "mv_all_holdings_metrics",
]

# Tier 3: Depend on Tier 2 MVs
NAV_TIER_3_MVS = [
    "mv_all_portfolio_summary",
    "mv_all_portfolio_risk_metrics",
    "mv_all_switch_advisor",
]

# Tier 4: Depend on Tier 3 MVs
NAV_TIER_4_MVS = [
    "mv_all_nifty_trajectory",
]

# Non-NAV MVs (only depend on holdings/transactions/schemes)
NON_NAV_MVS = [
    "mv_all_allocation_breakdown",
    "mv_all_audit_reconciliation",
]


def _upsert_refresh_metadata(
    cur,
    db_schema: str,
    mv_name: str,
    duration_ms: int,
    row_count: int,
    trigger_source: str,
    status: str,
    error_message: str | None = None,
) -> None:
    try:
        cur.execute(
            f"""
            INSERT INTO "{db_schema}"."mv_refresh_metadata"
              (view_name, last_refreshed_at, last_duration_ms, row_count, trigger_source, status, error_message)
            VALUES (%s, now(), %s, %s, %s, %s, %s)
            ON CONFLICT (view_name) DO UPDATE SET
              last_refreshed_at = EXCLUDED.last_refreshed_at,
              last_duration_ms = EXCLUDED.last_duration_ms,
              row_count = EXCLUDED.row_count,
              trigger_source = EXCLUDED.trigger_source,
              status = EXCLUDED.status,
              error_message = EXCLUDED.error_message;
            """,
            (mv_name, duration_ms, row_count, trigger_source, status, error_message),
        )
    except psycopg2.Error:
        pass


def _refresh_single_mv(
    dsn: str,
    db_schema: str,
    mv_name: str,
    trigger_source: str,
) -> tuple[str, bool, int, int, str | None]:
    mv_t0 = time.time()
    wconn = psycopg2.connect(dsn)
    try:
        wconn.autocommit = True
        with wconn.cursor() as cur:
            cur.execute("SET statement_timeout = '300s';")
            cur.execute(
                f'REFRESH MATERIALIZED VIEW CONCURRENTLY "{db_schema}"."{mv_name}";'
            )
            cur.execute(
                f'SELECT count(*)::integer FROM "{db_schema}"."{mv_name}";'
            )
            row_count = int(cur.fetchone()[0] or 0)
            duration_ms = max(1, int(round((time.time() - mv_t0) * 1000)))
            _upsert_refresh_metadata(
                cur,
                db_schema,
                mv_name,
                duration_ms,
                row_count,
                trigger_source,
                "success",
            )
            return mv_name, True, duration_ms, row_count, None
    except psycopg2.Error as exc:
        duration_ms = max(1, int(round((time.time() - mv_t0) * 1000)))
        err_msg = str(exc.pgerror or exc)
        try:
            with wconn.cursor() as cur:
                _upsert_refresh_metadata(
                    cur,
                    db_schema,
                    mv_name,
                    duration_ms,
                    0,
                    trigger_source,
                    "error",
                    err_msg,
                )
        except psycopg2.Error:
            pass
        return mv_name, False, duration_ms, 0, err_msg
    finally:
        wconn.close()


def refresh_all_materialized_views(
    conn,
    schema: str | None = None,
    include_non_nav: bool = False,
    trigger_source: str = "cli_nav_sync",
) -> None:
    """Refreshes NAV-dependent MVs concurrently in 4-tier parallel dependency order and logs timings."""
    db_schema = schema or os.environ.get("DB_SCHEMA", "portfolio")
    tiers = [
        list(NAV_TIER_1_MVS) + (list(NON_NAV_MVS) if include_non_nav else []),
        list(NAV_TIER_2_MVS),
        list(NAV_TIER_2B_MVS),
        list(NAV_TIER_3_MVS),
        list(NAV_TIER_4_MVS),
    ]
    total_target = sum(len(t) for t in tiers)
    dsn = _resolve_db_url() or getattr(conn, "dsn", "")

    t0 = time.time()
    refreshed = 0
    conn.commit()
    for tier in tiers:
        if not tier:
            continue
        with ThreadPoolExecutor(max_workers=len(tier)) as executor:
            futures = [
                executor.submit(
                    _refresh_single_mv, dsn, db_schema, mv_name, trigger_source
                )
                for mv_name in tier
            ]
            for fut in as_completed(futures):
                mv_name, ok, _dur, _cnt, err_msg = fut.result()
                if ok:
                    refreshed += 1
                else:
                    print(
                        f"  [MV WARN] Could not refresh {db_schema}.{mv_name}: {err_msg}"
                    )
    elapsed = time.time() - t0
    print(
        f"  * Materialized Views Refreshed: {refreshed}/{total_target} views updated in {elapsed:.2f}s (tier-parallel)"
    )


if __name__ == "__main__":
    import sys

    include_all = "--all" in sys.argv
    db_url = _resolve_db_url()
    if not db_url:
        print("DATABASE_URL not found", file=sys.stderr)
        sys.exit(1)
    conn = psycopg2.connect(db_url)
    try:
        refresh_all_materialized_views(
            conn,
            include_non_nav=include_all,
            trigger_source="cli_refresh_mvs",
        )
    finally:
        conn.close()
