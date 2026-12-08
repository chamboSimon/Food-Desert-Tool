"""Import USDA FNS SNAP retailers from the official live ArcGIS feature layer.

Run from backend/ after executing 01_create_snap_retailers_table.sql:
    python -m scripts.import_snap_retailers --state AR

Requires httpx and SQLAlchemy (already used by the Food Desert Tool backend).
A complete state's results are downloaded before any database writes occur.
The database upsert is one transaction; an error rolls it back.
This step does NOT change the existing mock food_resources table.
"""

import argparse
import math
import re
import time
from typing import Any

import httpx
from sqlalchemy import text

from app.db import engine

LAYER_URL = (
    "https://services1.arcgis.com/RLQu0rK7h4kbsBq5"
    "/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0"
)
QUERY_URL = f"{LAYER_URL}/query"
BATCH_SIZE = 400  # Safely below the live service's 1,000-feature limit.
DB_BATCH_SIZE = 200

UPSERT_SQL = text("""
    INSERT INTO public.snap_retailers (
        source_record_id, name, street_address, city, state, zip_code,
        store_type, latitude, longitude, location, incentive_program,
        source_name, retrieved_at
    ) VALUES (
        :source_record_id, :name, :street_address, :city, :state, :zip_code,
        :store_type, :latitude, :longitude,
        ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography,
        :incentive_program, 'USDA FNS SNAP Retailer Locator', NOW()
    )
    ON CONFLICT (source_record_id) DO UPDATE SET
        name = EXCLUDED.name,
        street_address = EXCLUDED.street_address,
        city = EXCLUDED.city,
        state = EXCLUDED.state,
        zip_code = EXCLUDED.zip_code,
        store_type = EXCLUDED.store_type,
        latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        location = EXCLUDED.location,
        incentive_program = EXCLUDED.incentive_program,
        retrieved_at = NOW()
""")


def get_json(client: httpx.Client, params: dict[str, Any]) -> dict[str, Any]:
    """Retry transient USDA ArcGIS rate limits and service errors."""
    for attempt in range(4):
        try:
            response = client.post(QUERY_URL, data=params)
            if response.status_code in {429, 500, 502, 503, 504}:
                response.raise_for_status()
            response.raise_for_status()
            payload = response.json()
            if not isinstance(payload, dict):
                raise ValueError("Unexpected non-object JSON from ArcGIS")
            if "error" in payload:
                raise RuntimeError(f"ArcGIS error: {payload['error']}")
            return payload
        except (httpx.TransportError, httpx.HTTPStatusError) as exc:
            if attempt == 3:
                raise RuntimeError(f"Could not reach USDA ArcGIS query: {exc}") from exc
            time.sleep(2 ** attempt)
    raise AssertionError("unreachable")


def clean_text(value: Any) -> str | None:
    if value is None:
        return None
    result = str(value).strip()
    return result or None


def normalize_feature(feature: dict[str, Any], expected_state: str) -> dict[str, Any] | None:
    fields = feature.get("attributes")
    if not isinstance(fields, dict):
        raise ValueError("ArcGIS feature lacks attributes")

    store_id = fields.get("Record_ID")
    name = clean_text(fields.get("Store_Name"))
    state = (clean_text(fields.get("State")) or "").upper()
    lat_raw, lon_raw = fields.get("Latitude"), fields.get("Longitude")
    if store_id is None or not name or state != expected_state or lat_raw is None or lon_raw is None:
        return None
    try:
        lat, lon = float(lat_raw), float(lon_raw)
        retailer_id = int(store_id)
    except (ValueError, TypeError):
        return None
    if not (math.isfinite(lat) and math.isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
        return None

    return {
        "source_record_id": retailer_id,
        "name": name,
        "street_address": clean_text(fields.get("Store_Street_Address")),
        "city": clean_text(fields.get("City")),
        "state": state,
        "zip_code": clean_text(fields.get("Zip_Code")),
        "store_type": clean_text(fields.get("Store_Type")),
        "latitude": lat,
        "longitude": lon,
        "incentive_program": clean_text(fields.get("Incentive_Program")),
    }


def import_state(state: str) -> None:
    if not re.fullmatch(r"[A-Z]{2}", state):
        raise ValueError("--state must be a two-letter state abbreviation, such as AR")

    filter_expression = f"State = '{state}'"
    with httpx.Client(timeout=60.0, follow_redirects=True) as client:
        listing = get_json(client, {
            "where": filter_expression,
            "returnIdsOnly": "true",
            "f": "json",
        })
        object_ids = listing.get("objectIds")
        if not isinstance(object_ids, list) or not object_ids:
            raise RuntimeError(f"No ArcGIS object IDs returned for {state}; nothing changed")
        if len(object_ids) < 100:
            raise RuntimeError(
                f"Only {len(object_ids)} retailers returned for {state}. "
                "Verify the source before importing; nothing changed."
            )
        print(f"ArcGIS listed {len(object_ids):,} stores for {state}.")

        rows: list[dict[str, Any]] = []
        skipped = 0
        seen_ids: set[int] = set()
        for start in range(0, len(object_ids), BATCH_SIZE):
            batch_ids = object_ids[start:start + BATCH_SIZE]
            data = get_json(client, {
                "objectIds": ",".join(str(value) for value in batch_ids),
                "outFields": "*",
                "returnGeometry": "false",
                "f": "json",
            })
            features = data.get("features")
            if not isinstance(features, list) or len(features) != len(batch_ids):
                raise RuntimeError(
                    "ArcGIS returned an incomplete batch. The source may have "
                    "updated during this run; please retry. Nothing was written."
                )
            for feature in features:
                row = normalize_feature(feature, state)
                if row is None:
                    skipped += 1
                    continue
                record_id = row["source_record_id"]
                if record_id in seen_ids:
                    raise RuntimeError(f"Duplicate USDA Record_ID {record_id}; nothing changed")
                seen_ids.add(record_id)
                rows.append(row)
            print(f"Downloaded {min(start + BATCH_SIZE, len(object_ids)):,} / {len(object_ids):,} stores", flush=True)

    if len(rows) < 100:
        raise RuntimeError("Too few valid retailer rows; database was not changed")

    # Write all rows in one transaction. Re-running is safe: existing IDs are updated.
    with engine.begin() as connection:
        for start in range(0, len(rows), DB_BATCH_SIZE):
            connection.execute(UPSERT_SQL, rows[start:start + DB_BATCH_SIZE])

    print(f"Imported/updated {len(rows):,} real SNAP retailers in {state}.")
    print(f"Skipped {skipped:,} records with missing ID, name, state, or valid coordinates.")
    print("Existing mock food_resources and USDA tract classifications were not changed.")
    print("Note: this is a source snapshot; repeat imports periodically for fresh data.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Import current USDA SNAP retailers for one state")
    parser.add_argument("--state", default="AR", help="Two-letter state code; default AR")
    args = parser.parse_args()
    import_state(args.state.strip().upper())
