from datetime import datetime, timedelta, timezone

from geoalchemy2.elements import WKTElement
from sqlalchemy import delete, func, select

from app.db import SessionLocal
from app.models import (
    FoodAccessArea,
    FoodResource,
    MobileDistribution,
)


def make_point(latitude: float, longitude: float) -> WKTElement:
    """
    Convert normal latitude/longitude values into a PostGIS POINT.

    Important:
        longitude = X
        latitude  = Y

    Therefore:
        POINT(longitude latitude)
    """
    return WKTElement(
        f"POINT({longitude} {latitude})",
        srid=4326,
    )


def make_multipolygon(coordinates: str) -> WKTElement:
    return WKTElement(
        f"MULTIPOLYGON((({coordinates})))",
        srid=4326,
    )


MOCK_AREAS = [
    {
        "tract_geoid": "MOCK0000001",
        "name": "Mock Pine Bluff Area 1",
        "classification": "low_income_low_access",
        "is_food_desert": True,
        "geometry": make_multipolygon(
            "-92.0700 34.2000, "
            "-92.0300 34.2000, "
            "-92.0300 34.2400, "
            "-92.0700 34.2400, "
            "-92.0700 34.2000"
        ),
    },
    {
        "tract_geoid": "MOCK0000002",
        "name": "Mock Pine Bluff Area 2",
        "classification": "adequate_access",
        "is_food_desert": False,
        "geometry": make_multipolygon(
            "-92.0300 34.2000, "
            "-91.9900 34.2000, "
            "-91.9900 34.2400, "
            "-92.0300 34.2400, "
            "-92.0300 34.2000"
        ),
    },
    {
        "tract_geoid": "MOCK0000003",
        "name": "Mock Pine Bluff Area 3",
        "classification": "low_income_low_access",
        "is_food_desert": True,
        "geometry": make_multipolygon(
            "-91.9900 34.2000, "
            "-91.9500 34.2000, "
            "-91.9500 34.2400, "
            "-91.9900 34.2400, "
            "-91.9900 34.2000"
        ),
    },
    {
        "tract_geoid": "MOCK0000004",
        "name": "Mock Pine Bluff Area 4",
        "classification": "low_income_low_access",
        "is_food_desert": True,
        "geometry": make_multipolygon(
            "-92.0500 34.2400, "
            "-92.0100 34.2400, "
            "-92.0100 34.2800, "
            "-92.0500 34.2800, "
            "-92.0500 34.2400"
        ),
    },
    {
        "tract_geoid": "MOCK0000005",
        "name": "Mock Pine Bluff Area 5",
        "classification": "adequate_access",
        "is_food_desert": False,
        "geometry": make_multipolygon(
            "-92.0500 34.1600, "
            "-92.0100 34.1600, "
            "-92.0100 34.2000, "
            "-92.0500 34.2000, "
            "-92.0500 34.1600"
        ),
    },
]


MOCK_RESOURCES = [
    {
        "name": "Mock Community Pantry 1",
        "resource_type": "FOOD_PANTRY",
        "address": "101 Mock Street",
        "latitude": 34.2180,
        "longitude": -92.0540,
        "hours": "Mon-Fri 9 AM-4 PM",
    },
    {
        "name": "Mock Community Pantry 2",
        "resource_type": "FOOD_PANTRY",
        "address": "202 Example Avenue",
        "latitude": 34.2260,
        "longitude": -92.0410,
        "hours": "Tue-Thu 10 AM-3 PM",
    },
    {
        "name": "Mock Community Pantry 3",
        "resource_type": "FOOD_PANTRY",
        "address": "303 Sample Road",
        "latitude": 34.2090,
        "longitude": -92.0210,
        "hours": "Wed 9 AM-2 PM",
    },
    {
        "name": "Mock Community Pantry 4",
        "resource_type": "FOOD_PANTRY",
        "address": "404 Demo Drive",
        "latitude": 34.2320,
        "longitude": -92.0120,
        "hours": "Mon-Sat 8 AM-5 PM",
    },
    {
        "name": "Mock Community Pantry 5",
        "resource_type": "FOOD_PANTRY",
        "address": "505 Test Lane",
        "latitude": 34.2510,
        "longitude": -92.0370,
        "hours": "Fri-Sat 10 AM-2 PM",
    },
    {
        "name": "Mock Community Pantry 6",
        "resource_type": "FOOD_PANTRY",
        "address": "606 Sample Street",
        "latitude": 34.2640,
        "longitude": -92.0210,
        "hours": "Mon-Fri 9 AM-3 PM",
    },
    {
        "name": "Mock Community Pantry 7",
        "resource_type": "FOOD_PANTRY",
        "address": "707 Example Road",
        "latitude": 34.1930,
        "longitude": -92.0320,
        "hours": "Tue 9 AM-1 PM",
    },
    {
        "name": "Mock Community Pantry 8",
        "resource_type": "FOOD_PANTRY",
        "address": "808 Demo Avenue",
        "latitude": 34.2140,
        "longitude": -91.9770,
        "hours": "Mon-Thu 11 AM-4 PM",
    },
    {
        "name": "Mock Regional Food Bank 1",
        "resource_type": "FOOD_BANK",
        "address": "901 Mock Boulevard",
        "latitude": 34.2240,
        "longitude": -92.0610,
        "hours": "Mon-Fri 8 AM-5 PM",
    },
    {
        "name": "Mock Regional Food Bank 2",
        "resource_type": "FOOD_BANK",
        "address": "902 Mock Boulevard",
        "latitude": 34.2420,
        "longitude": -92.0180,
        "hours": "Mon-Fri 8 AM-5 PM",
    },
    {
        "name": "Mock Regional Food Bank 3",
        "resource_type": "FOOD_BANK",
        "address": "903 Mock Boulevard",
        "latitude": 34.1850,
        "longitude": -92.0260,
        "hours": "Mon-Fri 9 AM-4 PM",
    },
    {
        "name": "Mock Regional Food Bank 4",
        "resource_type": "FOOD_BANK",
        "address": "904 Mock Boulevard",
        "latitude": 34.2280,
        "longitude": -91.9630,
        "hours": "Tue-Sat 9 AM-4 PM",
    },
    {
        "name": "Mock SNAP Retailer 1",
        "resource_type": "SNAP_RETAILER",
        "address": "1001 Market Street",
        "latitude": 34.2160,
        "longitude": -92.0480,
        "hours": "Daily 7 AM-10 PM",
    },
    {
        "name": "Mock SNAP Retailer 2",
        "resource_type": "SNAP_RETAILER",
        "address": "1002 Market Street",
        "latitude": 34.2310,
        "longitude": -92.0290,
        "hours": "Daily 8 AM-9 PM",
    },
    {
        "name": "Mock SNAP Retailer 3",
        "resource_type": "SNAP_RETAILER",
        "address": "1003 Market Street",
        "latitude": 34.2070,
        "longitude": -92.0060,
        "hours": "Daily 7 AM-11 PM",
    },
    {
        "name": "Mock SNAP Retailer 4",
        "resource_type": "SNAP_RETAILER",
        "address": "1004 Market Street",
        "latitude": 34.2170,
        "longitude": -91.9860,
        "hours": "Daily 8 AM-10 PM",
    },
    {
        "name": "Mock SNAP Retailer 5",
        "resource_type": "SNAP_RETAILER",
        "address": "1005 Market Street",
        "latitude": 34.2330,
        "longitude": -91.9710,
        "hours": "Daily 7 AM-10 PM",
    },
    {
        "name": "Mock SNAP Retailer 6",
        "resource_type": "SNAP_RETAILER",
        "address": "1006 Market Street",
        "latitude": 34.2470,
        "longitude": -92.0320,
        "hours": "Daily 8 AM-9 PM",
    },
    {
        "name": "Mock SNAP Retailer 7",
        "resource_type": "SNAP_RETAILER",
        "address": "1007 Market Street",
        "latitude": 34.2700,
        "longitude": -92.0200,
        "hours": "Daily 8 AM-10 PM",
    },
    {
        "name": "Mock SNAP Retailer 8",
        "resource_type": "SNAP_RETAILER",
        "address": "1008 Market Street",
        "latitude": 34.1780,
        "longitude": -92.0290,
        "hours": "Daily 9 AM-9 PM",
    },
]


def seed():
    session = SessionLocal()

    try:
        print("Removing previous mock data...")

        session.execute(
            delete(FoodAccessArea).where(
                FoodAccessArea.source == "mock"
            )
        )

        session.execute(
            delete(FoodResource).where(
                FoodResource.source == "mock"
            )
        )

        session.execute(
            delete(MobileDistribution).where(
                MobileDistribution.name.like("Mock %")
            )
        )

        print("Adding mock food-access areas...")

        for area_data in MOCK_AREAS:
            area = FoodAccessArea(
                **area_data,
                source="mock",
                source_year=2026,
            )
            session.add(area)

        print("Adding mock food resources...")

        for resource_data in MOCK_RESOURCES:
            latitude = resource_data["latitude"]
            longitude = resource_data["longitude"]

            resource = FoodResource(
                **resource_data,
                city="Pine Bluff",
                state="AR",
                location=make_point(latitude, longitude),
                source="mock",
                active=True,
            )

            session.add(resource)

        now = datetime.now(timezone.utc)

        print("Adding mock mobile distributions...")

        mobile_events = [
            MobileDistribution(
                name="Mock Mobile Distribution 1",
                address="1200 Mock Event Drive",
                city="Pine Bluff",
                state="AR",
                latitude=34.2210,
                longitude=-92.0440,
                location=make_point(34.2210, -92.0440),
                start_time=now + timedelta(days=3),
                end_time=now + timedelta(days=3, hours=3),
                organization="Mock Arkansas Food Organization",
                requirements="Open to the public",
                description="Mock drive-through food distribution.",
                active=True,
            ),
            MobileDistribution(
                name="Mock Mobile Distribution 2",
                address="1300 Example Event Road",
                city="Pine Bluff",
                state="AR",
                latitude=34.2470,
                longitude=-92.0170,
                location=make_point(34.2470, -92.0170),
                start_time=now + timedelta(days=10),
                end_time=now + timedelta(days=10, hours=3),
                organization="Mock Community Food Organization",
                requirements="Open to the public",
                description="Mock community food distribution.",
                active=True,
            ),
        ]

        session.add_all(mobile_events)

        session.commit()

        area_count = session.scalar(
            select(func.count()).select_from(FoodAccessArea)
        )

        resource_count = session.scalar(
            select(func.count()).select_from(FoodResource)
        )

        mobile_count = session.scalar(
            select(func.count()).select_from(MobileDistribution)
        )

        print()
        print("Seed complete.")
        print(f"Food-access areas: {area_count}")
        print(f"Food resources: {resource_count}")
        print(f"Mobile distributions: {mobile_count}")

    except Exception:
        session.rollback()
        raise

    finally:
        session.close()


if __name__ == "__main__":
    seed()