"""Step 11: source-confirmed, upcoming mobile food distributions only.

This endpoint NEVER queries the older fictional public.mobile_distributions table.
The search radius is in STRAIGHT-LINE miles, not driving distance.
"""

from fastapi import APIRouter, Query
from sqlalchemy import text

from app.db import engine

router = APIRouter()
METERS_PER_MILE = 1609.344

NEARBY_SQL = text("""
    SELECT event_id, title, provider, street_address, city, state, zip_code,
           latitude, longitude, starts_at, ends_at, time_zone, source_url,
           eligibility_notes, access_notes, verification_status, verified_at,
           ST_Distance(
               location,
               ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography
           ) / :meters_per_mile AS distance_miles
    FROM public.mobile_distribution_events
    WHERE verification_status = 'confirmed'
      AND verified_at >= now() - INTERVAL '30 days'
      AND ends_at >= now()
      AND starts_at < now() + (:days * INTERVAL '1 day')
      AND ST_DWithin(
          location,
          ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
          :radius_meters
      )
    ORDER BY starts_at ASC, distance_miles ASC, event_id ASC
    LIMIT :limit
""")


@router.get("/api/mobile-distributions/nearby")
def get_upcoming_mobile_distributions(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    radius: float = Query(25, gt=0, le=25),
    days: int = Query(30, ge=1, le=90),
    limit: int = Query(50, ge=1, le=100),
):
    """Return recently verified events that haven't ended, within radius and days."""
    params = {
        "lat": lat,
        "lng": lng,
        "radius_meters": radius * METERS_PER_MILE,
        "meters_per_mile": METERS_PER_MILE,
        "days": days,
        "limit": limit,
    }
    with engine.connect() as connection:
        rows = connection.execute(NEARBY_SQL, params).mappings().all()

    return [
        {
            "id": row["event_id"],
            "title": row["title"],
            "provider": row["provider"],
            "address": row["street_address"],
            "city": row["city"],
            "state": row["state"],
            "zipCode": row["zip_code"],
            "latitude": row["latitude"],
            "longitude": row["longitude"],
            "startsAt": row["starts_at"].isoformat(),
            "endsAt": row["ends_at"].isoformat(),
            "timeZone": row["time_zone"],
            "distanceMiles": round(float(row["distance_miles"]), 2),
            "sourceUrl": row["source_url"],
            "eligibilityNotes": row["eligibility_notes"],
            "accessNotes": row["access_notes"],
            "verificationStatus": row["verification_status"],
            "verifiedAt": row["verified_at"].isoformat(),
        }
        for row in rows
    ]
