from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select

from app.api.deps import DbSession
from app.models import FoodAccessArea
from app.schemas.food_access import FoodAccessResponse


router = APIRouter(
    prefix="/api",
    tags=["Food Access"],
)


@router.get(
    "/food-access",
    response_model=FoodAccessResponse,
)
def get_food_access(
    lat: Annotated[
        float,
        Query(ge=-90, le=90),
    ],
    lng: Annotated[
        float,
        Query(ge=-180, le=180),
    ],
    db: DbSession,
):
    # PostGIS uses longitude first. SRID 4326 identifies these as standard GPS coordinates.
    user_point = func.ST_SetSRID(
        func.ST_MakePoint(
            lng,
            lat,
        ),
        4326,
    )

    # Look up the stored area classification rather than calculating a new one from nearby resources.
    # ST_Covers includes points on an area boundary; the ID order gives a consistent first match.
    statement = (
        select(FoodAccessArea)
        .where(
            func.ST_Covers(
                FoodAccessArea.geometry,
                user_point,
            )
        )
        .order_by(FoodAccessArea.id)
        .limit(1)
    )

    area = db.scalars(statement).first()

    # No matching area means unknown coverage, not proof that food access is adequate.
    if area is None:
        raise HTTPException(
            status_code=404,
            detail="No food-access data covers this location.",
        )

    # Map database field names to the camelCase response expected by the frontend.
    return FoodAccessResponse(
        isFoodDesert=area.is_food_desert,
        classification=area.classification,
        tractId=area.tract_geoid,
        areaName=area.name,
    )