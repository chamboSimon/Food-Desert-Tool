from pydantic import BaseModel


# Define the response contract FastAPI validates and the frontend reads.
class FoodAccessResponse(BaseModel):
    isFoodDesert: bool
    classification: str
    tractId: str | None
    areaName: str