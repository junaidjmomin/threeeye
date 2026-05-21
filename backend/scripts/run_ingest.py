"""
Run a single ingestion connector from the CLI.

Usage:
  python -m scripts.run_ingest cert_in
  python -m scripts.run_ingest news --dispatch
"""
from __future__ import annotations

import argparse
import asyncio
import sys


async def main() -> int:
    parser = argparse.ArgumentParser(description="Run Third Eye ingest connector")
    parser.add_argument("source", help="Connector: news, cve, cert_in, rbi, shodan, hibp, mca21")
    parser.add_argument(
        "--dispatch",
        action="store_true",
        help="Enqueue process_signal Celery tasks",
    )
    args = parser.parse_args()

    from app.core.config import settings
    from app.ingest.runner import run_ingest

    api_key = ""
    if args.source in ("news", "news_feed"):
        api_key = settings.NEWS_API_KEY or ""
    elif args.source in ("cve", "cve_nvd"):
        api_key = settings.NVD_API_KEY or ""
    elif args.source == "shodan":
        api_key = settings.SHODAN_API_KEY or ""
    elif args.source == "hibp":
        api_key = settings.HIBP_API_KEY or ""

    try:
        result = await run_ingest(args.source, dispatch=args.dispatch, api_key=api_key)
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    print(
        f"{result.source}: fetched={result.fetched} "
        f"normalized={result.normalized} dispatched={result.dispatched}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
