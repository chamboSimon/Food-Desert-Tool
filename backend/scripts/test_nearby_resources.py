from geoalchemy2 import Geography
from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import FoodResource


TEST_LATITUDE = 34.2200
TEST_LONGITUDE = -92.0500

METERS_PER_MILE = 1609.344


def test_nearby_resources():
    session = SessionLocal()

    try:
        user_location = func.ST_SetSRID(
            func.ST_MakePoint(
                TEST_LONGITUDE,
                TEST_LATITUDE,
            ),
            4326,
        ).cast(
            Geography(
                geometry_type="POINT",
                srid=4326,
            )
        )

        distance_meters = func.ST_Distance(
            FoodResource.location,
            user_location,
        )

        statement = (
            select(
                FoodResource,
                (
                    distance_meters / METERS_PER_MILE
                ).label("distance_miles"),
            )
            .where(FoodResource.active.is_(True))
            .order_by(distance_meters)
            .limit(10)
        )

        results = session.execute(statement).all()

        print()
        print(
            f"Resources nearest "
            f"{TEST_LATITUDE}, {TEST_LONGITUDE}"
        )
        print()

        for resource, distance_miles in results:
            print(
                f"{resource.name:<30} "
                f"{resource.resource_type:<15} "
                f"{distance_miles:.2f} miles"
            )

    finally:
        session.close()


if __name__ == "__main__":
    test_nearby_resources()