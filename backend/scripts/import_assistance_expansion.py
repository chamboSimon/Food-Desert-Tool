"""Step 10F: review and import an *additional* source-listed batch, safely.

Invoked from backend/:
    python -m scripts.import_assistance_expansion prepare
    python -m scripts.import_assistance_expansion status
    python -m scripts.import_assistance_expansion import

Requires existing Step 10D importer: scripts/import_assistance_sites.py
Does not overwrite the Step 10D seed or previously approved review CSV.
"""

import argparse
from collections import Counter
from pathlib import Path

from scripts import import_assistance_sites as base

BASE_DIR = Path(__file__).resolve().parents[1] / "data"
base.SEED_PATH = BASE_DIR / "assistance_sites_expansion_seed.csv"
base.REVIEW_PATH = BASE_DIR / "assistance_sites_expansion_review.csv"


def status():
    if not base.REVIEW_PATH.is_file():
        print("Review file is not created yet; run 'prepare' first.")
        return
    _, rows = base.read_csv(base.REVIEW_PATH)
    approved = [r for r in rows if r.get("approved_for_import", "").strip().lower() == "yes"]
    print(f"Expansion records: {len(rows)}")
    print(f"Geocoding statuses: {dict(Counter(r.get('geocode_status') for r in rows))}")
    print(f"Approved for import: {len(approved)}")
    for r in approved:
        print(f"  - {r.get('name')} ({r.get('resource_type')})")
    print("Approval is not verification of current service hours or walk-up availability.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Safely import a separate statewide-expansion batch")
    parser.add_argument("action", choices=["prepare", "status", "import"])
    args = parser.parse_args()
    if args.action == "prepare":
        base.prepare()
    elif args.action == "status":
        status()
    else:
        base.import_approved()
