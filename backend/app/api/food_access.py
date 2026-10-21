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
    user_point = func.ST_SetSRID(
        func.ST_MakePoint(
            lng,
            lat,
        ),
        4326,
    )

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

    if area is None:
        raise HTTPException(
            status_code=404,
            detail="No food-access data covers this location.",
        )

    return FoodAccessResponse(
        isFoodDesert=area.is_food_desert,
        classification=area.classification,
        tractId=area.tract_geoid,
        areaName=area.name,
    )