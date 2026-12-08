
import httpx

from fastapi import APIRouter, HTTPException, Query

router = APIRouter()

CENSUS_GEOCODER_URL = (
    "https://geocoding.geo.census.gov"
    "/geocoder/locations/onelineaddress"
)


@router.get("/api/geocode")
async def geocode_address(
    address: str = Query(min_length=5, max_length=100),
):
    """Convert a U.S. street address into coordinates."""

    address = address.strip()

    if len(address) < 5:
        raise HTTPException(
            status_code=400,
            detail="Please enter a complete street address.",
        )

    params = {
        "address": address,
        "benchmark": "Public_AR_Current",
        "format": "json",
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                CENSUS_GEOCODER_URL,
                params=params,
            )

            response.raise_for_status()

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="The address lookup timed out.",
        )

    except httpx.HTTPError:
        raise HTTPException(
            status_code=502,
            detail="The Census Geocoder is unavailable.",
        )

    try:
        matches = response.json()["result"]["addressMatches"]

        if not matches:
            raise HTTPException(
                status_code=404,
                detail="No matching address was found.",
            )

        match = matches[0]
        coordinates = match["coordinates"]

        return {
            "matchedAddress": match["matchedAddress"],
            "latitude": coordinates["y"],
            "longitude": coordinates["x"],
        }

    except (ValueError, TypeError, KeyError):
        raise HTTPException(
            status_code=502,
            detail="Unexpected response from the Census Geocoder.",
        )
