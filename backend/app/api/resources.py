from typing import Annotated, Literal

from fastapi import APIRouter, Query
from geoalchemy2 import Geography
from sqlalchemy import cast, func, select

from app.api.deps import DbSession
from app.models import FoodResource
from app.schemas.resource import NearbyResourceResponse


router = APIRouter(
    prefix="/api/resources",
    tags=["Food Resources"],
)


METERS_PER_MILE = 1609.344


ResourceType = Literal[
    "FOOD_PANTRY",
    "FOOD_BANK",
    "SNAP_RETAILER",
]


@router.get(
    "/nearby",
    response_model=list[NearbyResourceResponse],
)
def get_nearby_resources(
    lat: Annotated[
        float,
        Query(ge=-90, le=90),
    ],
    lng: Annotated[
        float,
        Query(ge=-180, le=180),
    ],
    db: DbSession,
    radius: Annotated[
        float,
        Query(gt=0, le=50),
    ] = 10,
    resource_type: Annotated[
        ResourceType | None,
        Query(alias="type"),
    ] = None,
    limit: Annotated[
        int,
        Query(ge=1, le=100),
    ] = 50,
):
    # Geography lets PostGIS measure distances on the earth in meters instead of coordinate degrees.
    # Like the map, ST_MakePoint expects longitude before latitude.
    user_location = cast(
        func.ST_SetSRID(
            func.ST_MakePoint(
                lng,
                lat,
            ),
            4326,
        ),
        Geography(
            geometry_type="POINT",
            srid=4326,
        ),
    )

    # The UI works in miles, while the spatial query expects meters.
    radius_meters = radius * METERS_PER_MILE

    distance_meters = func.ST_Distance(
        FoodResource.location,
        user_location,
    )

    # Exclude inactive listings and let the database filter by radius before returning records.
    # These are geographic distances, not road routes or travel times.
    statement = (
        select(
            FoodResource,
            distance_meters.label("distance_meters"),
        )
        .where(
            FoodResource.active.is_(True),
            func.ST_DWithin(
                FoodResource.location,
                user_location,
                radius_meters,
            ),
        )
    )

    # Apply the category filter only when requested; otherwise include all supported resource types.
    if resource_type is not None:
        statement = statement.where(
            FoodResource.resource_type == resource_type
        )

    # Return the nearest matches first and cap the response size.
    statement = (
        statement
        .order_by(distance_meters)
        .limit(limit)
    )

    rows = db.execute(statement).all()

    results = []

    # Convert distances back to miles and shape each record for the frontend.
    for resource, distance in rows:
        results.append(
            NearbyResourceResponse(
                id=resource.id,
                name=resource.name,
                resourceType=resource.resource_type,
                address=resource.address,
                city=resource.city,
                state=resource.state,
                latitude=resource.latitude,
                longitude=resource.longitude,
                distanceMiles=round(
                    distance / METERS_PER_MILE,
                    2,
                ),
                hours=resource.hours,
                phone=resource.phone,
                website=resource.website,
            )
        )

    return results