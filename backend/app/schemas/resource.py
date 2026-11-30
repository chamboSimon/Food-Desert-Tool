from pydantic import BaseModel


# Return the map coordinates and display details without exposing the database geometry object.
class NearbyResourceResponse(BaseModel):
    id: int
    name: str
    resourceType: str
    address: str | None
    city: str | None
    state: str | None
    latitude: float
    longitude: float
    distanceMiles: float
    hours: str | None
    phone: str | None
    website: str | None