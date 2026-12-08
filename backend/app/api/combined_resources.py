"""Step 10E: nearby REAL store listings and directory-listed assistance sites.

Separate from the fictional public.food_resources table. Directory-listed
pantries are not asserted to be confirmed open. Food bank facilities may not
provide direct public pickup; the API returns directService for UI labeling.
"""

from typing import Literal

from fastapi import APIRouter, Query
from sqlalchemy import text

from app.db import engine

router = APIRouter()
METERS_PER_MILE = 1609.344
ResourceType = Literal["FOOD_PANTRY", "FOOD_BANK", "SNAP_RETAILER"]

SNAP_SQL = text("""
    SELECT source_record_id, name, street_address, city, state, zip_code,
           store_type, latitude, longitude, source_name,
           ST_Distance(location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography)
               / :meters_per_mile AS distance_miles
    FROM public.snap_retailers
    WHERE ST_DWithin(
        location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
        :radius_meters
    )
    ORDER BY distance_miles, source_record_id
    LIMIT :limit
""")

ASSISTANCE_SQL = text("""
    SELECT site_id, name, resource_type, street_address, city, state,
           zip_code, phone, latitude, longitude, source_name, source_url,
           source_reviewed_at, verification_status, direct_service,
           service_note,
           ST_Distance(location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography)
               / :meters_per_mile AS distance_miles
    FROM public.assistance_sites
    WHERE ST_DWithin(
        location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
        :radius_meters
    )
      AND (:site_type = 'ALL' OR resource_type = :site_type)
    ORDER BY distance_miles, site_id
    LIMIT :limit
""")


@router.get("/api/resources/combined/nearby")
def nearby_real_resources(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    radius: float = Query(10, gt=0, le=25),
    type: ResourceType | None = Query(None, description="Filter by resource type"),
    limit: int = Query(50, ge=1, le=100),
):
    """Only imported USDA SNAP stores and approved, source-listed assistance sites.

    Distances are straight-line miles; this endpoint never reads mock data.
    """
    params = {
        "lat": lat,
        "lng": lng,
        "radius_meters": radius * METERS_PER_MILE,
        "meters_per_mile": METERS_PER_MILE,
        "limit": limit,
    }
    resources = []

    with engine.connect() as connection:
        if type in (None, "SNAP_RETAILER"):
            snap_rows = connection.execute(SNAP_SQL, params).mappings().all()
            for row in snap_rows:
                resources.append({
                    "id": f"snap-{row['source_record_id']}",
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
                    "sourceUrl": None,
                    "verificationStatus": "usda_listed",
                    "directService": None,
                    "serviceNote": "SNAP participation and products may change; confirm before visiting.",
                })

        if type in (None, "FOOD_PANTRY", "FOOD_BANK"):
            assistance_rows = connection.execute(
                ASSISTANCE_SQL,
                {**params, "site_type": type if type in ("FOOD_PANTRY", "FOOD_BANK") else "ALL"},
            ).mappings().all()
            for row in assistance_rows:
                resources.append({
                    "id": f"site-{row['site_id']}",
                    "name": row["name"],
                    "resourceType": row["resource_type"],
                    "address": row["street_address"],
                    "city": row["city"],
                    "state": row["state"],
                    "zipCode": row["zip_code"],
                    "storeType": None,
                    "latitude": float(row["latitude"]),
                    "longitude": float(row["longitude"]),
                    "distanceMiles": round(float(row["distance_miles"]), 2),
                    "hours": None,
                    "phone": row["phone"],
                    "source": row["source_name"],
                    "sourceUrl": row["source_url"],
                    "sourceReviewedAt": row["source_reviewed_at"].isoformat(),
                    "verificationStatus": row["verification_status"],
                    "directService": bool(row["direct_service"]),
                    "serviceNote": row["service_note"],
                })

    # Each individual SQL query is sorted and limited, and this ensures an
    # ALL query gives the globally nearest `limit` results across both tables.
    resources.sort(key=lambda item: (item["distanceMiles"], item["id"]))
    return resources[:limit]
