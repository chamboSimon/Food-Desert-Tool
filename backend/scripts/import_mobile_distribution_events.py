"""Prepare, review, inspect, and import real one-off mobile distributions.

Run from backend/:
  python -m scripts.import_mobile_distribution_events prepare
  python -m scripts.import_mobile_distribution_events status
  python -m scripts.import_mobile_distribution_events import

Preparation NEVER writes to DB. No row is approved automatically.
Re-running prepare WILL NOT overwrite an existing review CSV.
"""

import argparse
import csv
from datetime import date, datetime, time
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy import text

ROOT = Path(__file__).resolve().parents[1]
SEED = ROOT / 'data' / 'mobile_distribution_candidates_dec2026.csv'
REVIEW = ROOT / 'data' / 'mobile_distribution_review.csv'
TIME_ZONE = ZoneInfo('America/Chicago')
CENSUS_URL = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress'
REVIEW_FIELDS = [
    'event_id', 'title', 'provider', 'street_address', 'city', 'state', 'zip_code',
    'event_date', 'start_local', 'end_local', 'source_url',
    'eligibility_notes', 'access_notes', 'geocode_status',
    'census_matched_address', 'latitude', 'longitude',
    'approved_for_import', 'schedule_verified_at', 'review_note',
]


def read_csv(path: Path):
    if not path.exists():
        raise SystemExit(f'Missing file: {path}')
    with path.open('r', newline='', encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def write_review(rows):
    with REVIEW.open('w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=REVIEW_FIELDS)
        writer.writeheader()
        writer.writerows(rows)


def prepare():
    if REVIEW.exists():
        raise SystemExit(
            f'Review CSV already exists: {REVIEW}\n'
            'Refusing to overwrite your approvals. Rename or back it up first.'
        )
    seeds = read_csv(SEED)
    reviewed = []
    with httpx.Client(timeout=25, follow_redirects=True) as client:
        for index, item in enumerate(seeds, start=1):
            row = {field: item.get(field, '') for field in REVIEW_FIELDS}
            row['approved_for_import'] = 'no'
            row['schedule_verified_at'] = ''
            row['review_note'] = 'Confirm official event schedule, eligibility, and address.'
            address = ', '.join([row['street_address'], row['city'], row['state'], row['zip_code']])
            try:
                response = client.get(CENSUS_URL, params={
                    'address': address,
                    'benchmark': 'Public_AR_Current',
                    'format': 'json',
                })
                response.raise_for_status()
                matches = response.json()['result']['addressMatches']
                if not matches:
                    row['geocode_status'] = 'no_unique_match'
                else:
                    match = matches[0]
                    target = match['matchedAddress']
                    coords = match['coordinates']
                    row['census_matched_address'] = target
                    row['latitude'] = coords['y']
                    row['longitude'] = coords['x']
                    # Conservative check; still requires manual source approval.
                    source_num = row['street_address'].split()[0].strip('.,').upper()
                    parts = [part.strip().upper() for part in target.split(',')]
                    target_num = parts[0].split()[0].strip('.,') if parts and parts[0] else ''
                    same_city = len(parts) > 1 and parts[1] == row['city'].upper()
                    same_state = len(parts) > 2 and parts[2] == row['state'].upper()
                    same_zip = len(parts) > 3 and parts[3].split('-')[0] == row['zip_code']
                    row['geocode_status'] = (
                        'matched' if source_num == target_num and same_city and same_state and same_zip
                        else 'needs_address_review'
                    )
                    if row['geocode_status'] != 'matched':
                        row['review_note'] = 'Address differs from source; do not approve until resolved.'
            except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError) as exc:
                row['geocode_status'] = 'lookup_error'
                row['review_note'] = f'Census lookup failed: {type(exc).__name__}'
            reviewed.append(row)
            print(f"[{index}/{len(seeds)}] {row['title']}: {row['geocode_status']}")
    write_review(reviewed)
    print(f'Prepared: {REVIEW}')
    print('Nothing was written to Supabase. All approvals are initially no.')


def status():
    rows = read_csv(REVIEW)
    print(f'Total candidate events: {len(rows)}')
    for row in rows:
        print(
            f"{row['event_id']}: geocode={row['geocode_status']}, "
            f"approved={row['approved_for_import']}, "
            f"schedule_verified_at={row['schedule_verified_at'] or '(blank)'}"
        )
    print('Approved:', sum(row['approved_for_import'].strip().lower() == 'yes' for row in rows))


UPSERT = text("""
    INSERT INTO public.mobile_distribution_events (
        event_id, title, provider, street_address, city, state, zip_code,
        latitude, longitude, location, starts_at, ends_at, time_zone,
        source_url, eligibility_notes, access_notes,
        verification_status, verified_at
    ) VALUES (
        :event_id, :title, :provider, :street_address, :city, :state, :zip_code,
        :latitude, :longitude,
        ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography,
        :starts_at, :ends_at, 'America/Chicago',
        :source_url, :eligibility_notes, :access_notes,
        'confirmed', :verified_at
    )
    ON CONFLICT (event_id) DO UPDATE SET
        title = EXCLUDED.title,
        provider = EXCLUDED.provider,
        street_address = EXCLUDED.street_address,
        city = EXCLUDED.city,
        state = EXCLUDED.state,
        zip_code = EXCLUDED.zip_code,
        latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        location = EXCLUDED.location,
        starts_at = EXCLUDED.starts_at,
        ends_at = EXCLUDED.ends_at,
        source_url = EXCLUDED.source_url,
        eligibility_notes = EXCLUDED.eligibility_notes,
        access_notes = EXCLUDED.access_notes,
        verification_status = EXCLUDED.verification_status,
        verified_at = EXCLUDED.verified_at,
        updated_at = now()
""")


def import_approved():
    rows = read_csv(REVIEW)
    approved = [row for row in rows if row['approved_for_import'].strip().lower() == 'yes']
    if not approved:
        print('No rows approved for import; no database writes.')
        return

    now = datetime.now(tz=TIME_ZONE)
    prepared = []
    for row in approved:
        rid = row['event_id']
        if row['geocode_status'] != 'matched':
            raise SystemExit(f'Cannot import {rid}: geocode_status must be matched.')
        try:
            verified_day = date.fromisoformat(row['schedule_verified_at'].strip())
        except ValueError as exc:
            raise SystemExit(
                f'Cannot import {rid}: schedule_verified_at must be YYYY-MM-DD; '
                'confirm the organizer schedule before entering your review date.'
            ) from exc
        verified_at = datetime.combine(verified_day, time(12), tzinfo=TIME_ZONE)
        if verified_day > now.date() or (now.date() - verified_day).days > 30:
            raise SystemExit(f'Cannot import {rid}: schedule review date is future or older than 30 days.')
        try:
            start = datetime.combine(
                date.fromisoformat(row['event_date']),
                time.fromisoformat(row['start_local']),
                tzinfo=TIME_ZONE,
            )
            end = datetime.combine(
                date.fromisoformat(row['event_date']),
                time.fromisoformat(row['end_local']),
                tzinfo=TIME_ZONE,
            )
            latitude = float(row['latitude'])
            longitude = float(row['longitude'])
        except ValueError as exc:
            raise SystemExit(f'Invalid date, time or coordinates in {rid}: {exc}') from exc
        if end <= start or end <= now:
            raise SystemExit(f'Cannot import {rid}: invalid or expired event schedule.')
        if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
            raise SystemExit(f'Cannot import {rid}: coordinates out of range.')
        if not row['source_url'].startswith('https://'):
            raise SystemExit(f'Cannot import {rid}: source_url must be HTTPS.')
        prepared.append({
            'event_id': rid,
            'title': row['title'],
            'provider': row['provider'],
            'street_address': row['street_address'],
            'city': row['city'],
            'state': row['state'],
            'zip_code': row['zip_code'],
            'latitude': latitude,
            'longitude': longitude,
            'starts_at': start,
            'ends_at': end,
            'source_url': row['source_url'],
            'eligibility_notes': row['eligibility_notes'] or None,
            'access_notes': row['access_notes'] or None,
            'verified_at': verified_at,
        })
    # Import DB only after all approved rows pass validation.
    from app.db import engine
    with engine.begin() as connection:
        for params in prepared:
            connection.execute(UPSERT, params)
    print(f'Imported/updated {len(prepared)} confirmed mobile event(s).')
    print('Existing mock mobile_distributions, assistance_sites, and SNAP retailers unchanged.')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['prepare', 'status', 'import'])
    args = parser.parse_args()
    if args.command == 'prepare':
        prepare()
    elif args.command == 'status':
        status()
    else:
        import_approved()


if __name__ == '__main__':
    main()
