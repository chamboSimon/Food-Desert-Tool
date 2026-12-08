"""Real 2025 USDA SRAM food-access lookup by 2020 Census tract."""

import httpx
from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import text

from app.api.deps import DbSession

router = APIRouter(tags=["Food Access - USDA 2025"])

CENSUS_COORDINATES_URL = (
    "https://geocoding.geo.census.gov/geocoder/geographies/coordinates"
)


@router.get("/api/food-access/real")
async def real_food_access(
    db: DbSession,
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
):
    """Match a point to a 2020 tract, then read its official 2025 USDA indicator."""
    params = {
        "x": lng,
        "y": lat,
        "benchmark": "Public_AR_Census2020",
        "vintage": "Census2020_Census2020",
        "format": "json",
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.get(CENSUS_COORDINATES_URL, params=params)
            response.raise_for_status()
            geographies = response.json()["result"]["geographies"]
    except (httpx.TimeoutException,) as exc:
        raise HTTPException(
            status_code=504, detail="Census tract lookup timed out."
        ) from exc
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(
            status_code=502, detail="Census tract lookup is unavailable."
        ) from exc

    census_tracts = geographies.get("Census Tracts", [])
    if not census_tracts:
        raise HTTPException(
            status_code=404, detail="No matching 2020 U.S. Census tract was found."
        )

    tract = census_tracts[0]
    geoid = str(tract.get("GEOID", ""))
    if len(geoid) != 11 or not geoid.isdigit():
        raise HTTPException(status_code=502, detail="Invalid Census tract GEOID.")

    record = db.execute(
        text("""
            SELECT is_low_income_low_access, state_name, county_name
            FROM public.usda_sram_tracts
            WHERE tract_geoid = :tract_geoid
        """),
        {"tract_geoid": geoid},
    ).mappings().first()

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="No USDA 2025 SRAM classification is available for this tract.",
        )

    flagged = record["is_low_income_low_access"]
    return {
        "isFoodDesert": flagged,  # Compatibility with the existing frontend type.
        "classification": (
            "USDA low-income and low-access (1 mile urban / 10 miles rural)"
            if flagged else "Not flagged by the selected USDA low-income/low-access measure"
        ),
        "tractId": geoid,
        "areaName": f"2020 Census Tract {geoid}",
        "source": "USDA ERS 2025 SNAP-authorized Retailer Access Map",
        "sourceYear": 2025,
        "indicator": "SD_SRAM_LILATracts_1And10",
    }
