from pydantic import BaseModel


class FoodAccessResponse(BaseModel):
    isFoodDesert: bool
    classification: str
    tractId: str | None
    areaName: str