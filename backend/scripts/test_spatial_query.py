from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import FoodAccessArea


TEST_LATITUDE = 34.2200 
TEST_LONGITUDE = -92.0500

# TEST_LATITUDE = 34.3200
# TEST_LONGITUDE = -92.1000


def test_food_access():
    session = SessionLocal()

    try:
        user_point = func.ST_SetSRID(
            func.ST_MakePoint(
                TEST_LONGITUDE,
                TEST_LATITUDE,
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
        )

        area = session.execute(
            statement
        ).scalar_one_or_none()

        print()
        print(
            f"Testing location: "
            f"{TEST_LATITUDE}, {TEST_LONGITUDE}"
        )
        print()

        if area is None:
            print("No mock food-access area contains this location.")
            return

        print(f"Area: {area.name}")
        print(f"Tract: {area.tract_geoid}")
        print(f"Classification: {area.classification}")
        print(f"Food desert: {area.is_food_desert}")

    finally:
        session.close()


if __name__ == "__main__":
    test_food_access()