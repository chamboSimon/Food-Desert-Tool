from datetime import datetime
from typing import Any

from geoalchemy2 import Geometry
from sqlalchemy import BigInteger, Boolean, DateTime, Integer, Text, func 
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base

class FoodAccessArea(Base):
    __tablename__ = "food_access_areas"
    __table_args__ = {"schema": "public"}

    # Columns for the food_access_areas table
    id: Mapped[int] = mapped_column(
        BigInteger,
        primary_key=True,
    )

    # Geographic identifier for the census tract
    tract_geoid: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    # Name of the food access area
    name: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    # Classification of the food access area (e.g., "food desert", "food swamp", etc.)
    classification: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    # Flag indicating if the area is a food desert
    is_food_desert: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
    )

    # Store the area boundary so the API can check whether a selected point falls inside it.
    # A multipolygon supports areas made up of separate pieces.
    geometry: Mapped[Any] = mapped_column(
        Geometry(
            geometry_type="MULTIPOLYGON",
            srid=4326,
            spatial_index=False,
        ),
        nullable=False,
    )

    
    source: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default="mock",
    )

    # Year the data was sourced from
    source_year: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    # Timestamp indicating when the record was created
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    