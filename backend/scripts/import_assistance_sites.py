"""Step 10D: prepare and selectively import source-listed Arkansas food assistance sites.

From the backend directory:
    python -m scripts.import_assistance_sites prepare
    # Review/edit data/assistance_sites_geocoded_review.csv; set approved_for_import=yes
    python -m scripts.import_assistance_sites import

Safety: Never import unmatched/ambiguous geocodes; never presume current hours.
The import does NOT update the existing mock food_resources or snap_retailers.
"""

import argparse
import csv
import math
import re
import time
from collections import Counter
from pathlib import Path

import httpx
from sqlalchemy import text

BASE = Path(__file__).resolve().parents[1] / "data"
SEED_PATH = BASE / "assistance_sites_seed.csv"
REVIEW_PATH = BASE / "assistance_sites_geocoded_review.csv"
GEOCODER = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
REVIEW_EXTRA = ["geocode_status", "census_matched_address", "latitude", "longitude", "approved_for_import", "review_note"]
UPSERT = text("""
INSERT INTO public.assistance_sites (
    site_id, name, resource_type, street_address, city, state, zip_code,
    phone, source_name, source_url, source_reviewed_at, verification_status,
    direct_service, service_note, latitude, longitude, location,
    census_matched_address, imported_at
) VALUES (
    :site_id, :name, :resource_type, :street_address, :city, :state, :zip_code,
    :phone, :source_name, :source_url, :source_reviewed_at, :verification_status,
    :direct_service, :service_note, :latitude, :longitude,
    ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography,
    :census_matched_address, NOW()
)
ON CONFLICT (site_id) DO UPDATE SET
    name=EXCLUDED.name, resource_type=EXCLUDED.resource_type,
    street_address=EXCLUDED.street_address, city=EXCLUDED.city,
    state=EXCLUDED.state, zip_code=EXCLUDED.zip_code, phone=EXCLUDED.phone,
    source_name=EXCLUDED.source_name, source_url=EXCLUDED.source_url,
    source_reviewed_at=EXCLUDED.source_reviewed_at,
    verification_status=EXCLUDED.verification_status,
    direct_service=EXCLUDED.direct_service, service_note=EXCLUDED.service_note,
    latitude=EXCLUDED.latitude, longitude=EXCLUDED.longitude,
    location=EXCLUDED.location,
    census_matched_address=EXCLUDED.census_matched_address,
    imported_at=NOW()
""")


def read_csv(path: Path) -> tuple[list[str], list[dict[str, str]]]:
    if not path.is_file():
        raise SystemExit(f"Missing {path}. Check that you copied the starter CSV.")
    with path.open(newline="", encoding="utf-8-sig") as stream:
        reader = csv.DictReader(stream)
        headers = list(reader.fieldnames or [])
        rows = list(reader)
    if not rows:
        raise SystemExit(f"No rows in {path}")
    if len({r.get('site_id') for r in rows}) != len(rows):
        raise SystemExit("Duplicate site_id values found; fix before continuing")
    return headers, rows


def geocode(client: httpx.Client, row: dict[str,str]) -> dict[str, str]:
    out = {"geocode_status": "service_error", "census_matched_address": "",
           "latitude": "", "longitude": "", "approved_for_import": "no", "review_note": ""}
    address = f"{row['street_address']}, {row['city']}, {row['state']} {row['zip_code']}"
    try:
        response = client.get(GEOCODER, params={
            "address": address,
            "benchmark": "Public_AR_Current",
            "format": "json",
        })
        response.raise_for_status()
        matches = response.json()["result"]["addressMatches"]
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        out["review_note"] = f"Geocoder request or response failed: {type(exc).__name__}"
        return out
    if len(matches) != 1:
        out["geocode_status"] = "no_unique_match"
        out["review_note"] = f"Expected one matching address; received {len(matches)}"
        return out
    m = matches[0]
    parts = m.get("addressComponents", {})
    matched = str(m.get("matchedAddress") or "")
    out["census_matched_address"] = matched
    try:
        lat = float(m["coordinates"]["y"])
        lon = float(m["coordinates"]["x"])
    except (TypeError, KeyError, ValueError):
        out["geocode_status"] = "invalid_coordinates"
        return out
    if not (math.isfinite(lat) and math.isfinite(lon) and 33.0 < lat < 36.6 and -95 < lon < -89.5):
        out["geocode_status"] = "outside_arkansas"
        return out
    out["latitude"] = str(lat)
    out["longitude"] = str(lon)
    city = str(parts.get("city") or "").strip().upper()
    state = str(parts.get("state") or "").strip().upper()
    zip_code = str(parts.get("zip") or "").strip()[:5]
    wanted_num = re.match(r"^\s*(\d+)", row["street_address"])
    matched_num = re.match(r"^\s*(\d+)", matched)
    if (state != row["state"].upper()
        or city != row["city"].upper()
        or (zip_code and zip_code != row["zip_code"])
        or not wanted_num or not matched_num
        or wanted_num.group(1) != matched_num.group(1)):
        out["geocode_status"] = "needs_address_review"
        out["review_note"] = "City, state, ZIP, or street number differs from source; do not approve without resolving."
        return out
    out["geocode_status"] = "matched"
    out["review_note"] = "Confirm geocoded point belongs to the listed provider before setting approved_for_import=yes."
    return out


def prepare() -> None:
    headers, seeds = read_csv(SEED_PATH)
    needed = {"site_id", "street_address", "city", "state", "zip_code", "source_url"}
    if not needed.issubset(headers):
        raise SystemExit(f"Seed file missing columns: {sorted(needed - set(headers))}")
    # Never overwrite earlier manually approved work without an explicit backup.
    if REVIEW_PATH.exists():
        raise SystemExit(f"Review file already exists: {REVIEW_PATH}. Rename or back it up first.")
    results=[]
    with httpx.Client(timeout=20.0, follow_redirects=True) as client:
        for i,row in enumerate(seeds,1):
            parsed = geocode(client, row)
            results.append({**row, **parsed})
            print(f"[{i}/{len(seeds)}] {row['name']}: {parsed['geocode_status']}", flush=True)
            time.sleep(0.25)  # Be polite to the public service.
    with REVIEW_PATH.open('w', newline='', encoding='utf-8') as stream:
        writer = csv.DictWriter(stream, fieldnames=headers + REVIEW_EXTRA)
        writer.writeheader()
        writer.writerows(results)
    print(f"Prepared review file: {REVIEW_PATH}")
    print('Geocode statuses:', dict(Counter(r['geocode_status'] for r in results)))
    print('Nothing was written to Supabase. Review records and approve only confirmed locations.')


def import_approved() -> None:
    headers, rows = read_csv(REVIEW_PATH)
    required = {"site_id", "approved_for_import", "geocode_status", "latitude", "longitude",
                "census_matched_address", "name", "resource_type", "street_address", "city",
                "state", "zip_code", "phone", "source_name", "source_url", "source_reviewed_at",
                "verification_status", "direct_service", "service_note"}
    if not required.issubset(headers):
        raise SystemExit(f"Review file missing columns: {sorted(required-set(headers))}")
    approved = [row for row in rows if row['approved_for_import'].strip().lower()=='yes']
    if not approved:
        raise SystemExit("No rows marked approved_for_import=yes. Nothing written to database.")
    prepared = []
    for row in approved:
        if row['geocode_status']!='matched':
            raise SystemExit(f"Cannot import {row['site_id']}: geocode_status must be matched")
        if row['resource_type'] not in {'FOOD_PANTRY','FOOD_BANK'}:
            raise SystemExit(f"Invalid resource_type for {row['site_id']}")
        if row['verification_status'] not in {'directory_listed','organization_listed','operator_confirmed'}:
            raise SystemExit(f"Invalid verification_status for {row['site_id']}")
        if row['state']!='AR' or not row['source_url'].startswith('https://'):
            raise SystemExit(f"Invalid state/source_url for {row['site_id']}")
        try:
            lat,lon=float(row['latitude']),float(row['longitude'])
        except ValueError as exc:
            raise SystemExit(f"Invalid coordinates for {row['site_id']}") from exc
        if not (math.isfinite(lat) and math.isfinite(lon) and 33 < lat < 36.6 and -95 < lon < -89.5):
            raise SystemExit(f"Coordinates outside Arkansas for {row['site_id']}")
        if row['direct_service'].lower() not in {'yes','no'}:
            raise SystemExit(f"Invalid direct_service for {row['site_id']}")
        if not row['census_matched_address'].strip():
            raise SystemExit(f"Missing matched address for {row['site_id']}")
        prepared.append({
            **{key: row[key].strip() or None for key in [
                'site_id','name','resource_type','street_address','city','state','zip_code',
                'phone','source_name','source_url','source_reviewed_at',
                'verification_status','service_note','census_matched_address']},
            'latitude':lat,'longitude':lon,
            'direct_service':row['direct_service'].lower()=='yes',
        })
    # Import only after all approved records have passed validation; one transaction.
    from app.db import engine
    with engine.begin() as connection:
        connection.execute(UPSERT, prepared)
    print(f"Imported/updated {len(prepared)} approved assistance site(s) in public.assistance_sites.")
    print('Other tables (mock resources, SNAP retailers, food-access tracts) were not changed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Prepare or import real assistance-site directory listings')
    parser.add_argument('action', choices=['prepare','import'])
    args=parser.parse_args()
    if args.action=='prepare':
        prepare()
    else:
        import_approved()
