"""Step 10B: search imported USDA SNAP retailers by radius.

Add this file as backend/app/api/real_snap_resources.py and register the router
in backend/app/main.py. This endpoint reads public.snap_retailers and does
not query or modify the fictional public.food_resources records.
"""

from fastapi import APIRouter, Query
from sqlalchemy import text

from app.db import engine

router = APIRouter()

METERS_PER_MILE = 1609.344

NEARBY_SNAP_SQL = text(
    """
    SELECT
        source_record_id,
        name,
        street_address,
        city,
        state,
        zip_code,
        store_type,
        latitude,
        longitude,
        source_name,
        ST_Distance(
            location,
            ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography
        ) / :meters_per_mile AS distance_miles
    FROM public.snap_retailers
    WHERE ST_DWithin(
        location,
        ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
        :radius_meters
    )
    ORDER BY distance_miles ASC, source_record_id ASC
    LIMIT :limit
    """
)


@router.get("/api/resources/snap/nearby")
def get_nearby_real_snap_retailers(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    radius: float = Query(10, gt=0, le=25),
    limit: int = Query(50, ge=1, le=100),
):
    """Return actual imported USDA SNAP stores, sorted by straight-line miles.

    No mock food pantries, banks, or retailers are included in the result.
    """
    with engine.connect() as connection:
        rows = connection.execute(
            NEARBY_SNAP_SQL,
            {
                "lat": lat,
                "lng": lng,
                "radius_meters": radius * METERS_PER_MILE,
                "meters_per_mile": METERS_PER_MILE,
                "limit": limit,
            },
        ).mappings().all()

    return [
        {
            "id": int(row["source_record_id"]),
            "name": row["name"],
            "resourceType": "SNAP_RETAILER",
            "address": row["street_address"],
            "city": row["city"],
            "state": row["state"],
            "zipCode": row["zip_code"],
            "storeType": row["store_type"],
            "latitude": float(row["latitude"]),
            "longitude": float(row["longitude"]),
            "distanceMiles": round(float(row["distance_miles"]), 2),
            "hours": None,
            "phone": None,
            "source": row["source_name"],
        }
        for row in rows
    ]
