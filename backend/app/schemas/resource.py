from pydantic import BaseModel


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