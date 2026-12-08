"""Import the USDA 2025 SRAM straight-line LILA 1/10-mile indicator.

Usage (from backend/):
    python -m scripts.import_usda_sram data/usda_2025_sram.zip

First create public.usda_sram_tracts in the Supabase SQL editor.
"""

import csv
import io
import re
import sys
import zipfile
from pathlib import Path

from sqlalchemy import text

from app.db import engine

EXPECTED_CSV_NAME = "SRAM Straight Line Distance Data.csv"
TRACT_COLUMN = "CensusTract20"
INDICATOR_COLUMN = "SD_SRAM_LILATracts_1And10"
BATCH_SIZE = 500

INSERT_SQL = text("""
    INSERT INTO public.usda_sram_tracts
        (tract_geoid, state_name, county_name, is_low_income_low_access,
         source_year, tract_vintage, source_name, indicator, updated_at)
    VALUES
        (:tract_geoid, :state_name, :county_name, :is_low_income_low_access,
         2025, 2020, 'USDA ERS 2025 SRAM',
         'SD_SRAM_LILATracts_1And10', NOW())
    ON CONFLICT (tract_geoid) DO UPDATE SET
        state_name = EXCLUDED.state_name,
        county_name = EXCLUDED.county_name,
        is_low_income_low_access = EXCLUDED.is_low_income_low_access,
        updated_at = NOW()
""")


def parse_indicator(value: str | None) -> bool | None:
    normalized = (value or "").strip().lower()
    if normalized in {"1", "1.0", "true"}:
        return True
    if normalized in {"0", "0.0", "false"}:
        return False
    if normalized == "":
        return None  # USDA did not provide a classification for this row.
    raise ValueError(f"Unexpected USDA indicator value: {value!r}")


def import_sram(zip_path: Path) -> None:
    if not zip_path.is_file():
        raise SystemExit(f"ZIP not found: {zip_path}")

    with zipfile.ZipFile(zip_path) as archive:
        csv_matches = [
            name for name in archive.namelist()
            if Path(name).name.lower() == EXPECTED_CSV_NAME.lower()
        ]
        if len(csv_matches) != 1:
            raise SystemExit(
                "Expected exactly one straight-line CSV in USDA ZIP. "
                f"Found these members instead: {archive.namelist()}"
            )

        with archive.open(csv_matches[0]) as binary_stream:
            with io.TextIOWrapper(binary_stream, encoding="cp1252", newline="") as stream:
                reader = csv.DictReader(stream)
                required = {TRACT_COLUMN, INDICATOR_COLUMN}
                missing = required.difference(reader.fieldnames or [])
                if missing:
                    raise SystemExit(
                        f"Missing USDA CSV columns {sorted(missing)}. "
                        f"Actual columns: {reader.fieldnames}"
                    )

                batch: list[dict] = []
                loaded = 0
                no_indicator = 0
                seen: set[str] = set()

                # One transaction: failure rolls back this import rather than leaving partial data.
                with engine.begin() as connection:
                    for row in reader:
                        tract = (row.get(TRACT_COLUMN) or "").strip()
                        if not re.fullmatch(r"[0-9]{11}", tract):
                            raise ValueError(f"Invalid 2020 tract GEOID: {tract!r}")
                        if tract in seen:
                            raise ValueError(f"Duplicate tract GEOID: {tract}")
                        seen.add(tract)

                        indicator = parse_indicator(row.get(INDICATOR_COLUMN))
                        if indicator is None:
                            no_indicator += 1
                            continue

                        batch.append({
                            "tract_geoid": tract,
                            "state_name": (row.get("State") or "").strip() or None,
                            "county_name": (row.get("County20") or "").strip() or None,
                            "is_low_income_low_access": indicator,
                        })

                        if len(batch) >= BATCH_SIZE:
                            connection.execute(INSERT_SQL, batch)
                            loaded += len(batch)
                            batch.clear()

                    if batch:
                        connection.execute(INSERT_SQL, batch)
                        loaded += len(batch)

                    # Sanity check guards against importing the wrong or truncated dataset.
                    if loaded < 70_000:
                        raise ValueError(
                            f"Only {loaded} tracts found; expected roughly 80,000. "
                            "Transaction rolled back. Verify the ZIP is the 2025 SRAM archive."
                        )

    print(f"Imported/updated {loaded:,} USDA 2025 SRAM tract rows.")
    print(f"Skipped {no_indicator:,} rows missing this measure.")
    print("Original mock polygons and mock resources were not changed.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(
            "Usage: python -m scripts.import_usda_sram data/usda_2025_sram.zip"
        )
    import_sram(Path(sys.argv[1]).expanduser())
