from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.food_access import router as food_access_router
from app.api.resources import router as resources_router
from app.db import engine


app = FastAPI(
    title="Food Desert Tool API",
    version="0.1.0",
)


# Allow the local frontend to call this API from a different development port.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Register the two lookups used by the main search page.
app.include_router(food_access_router)
app.include_router(resources_router)


@app.get("/")
def root():
    return {
        "name": "Food Desert Tool API",
        "status": "running",
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
    }


@app.get("/api/health/database")
def database_health_check():
    try:
        with engine.connect() as connection:
            # Check the database connection and report whether the PostGIS extension is installed.
            database_name = connection.execute(
                text("SELECT current_database();")
            ).scalar_one()

            postgis_version = connection.execute(
                text(
                    """
                    SELECT extversion
                    FROM pg_extension
                    WHERE extname = 'postgis';
                    """
                )
            ).scalar_one_or_none()

        return {
            "status": "healthy",
            "database": database_name,
            "postgis": postgis_version,
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Database connection failed.",
        )



















# from fastapi import FastAPI, HTTPException
# from fastapi.middleware.cors import CORSMiddleware
# from sqlalchemy import text

# from app.db import engine


# app = FastAPI(
#     title="Food Desert Tool API",
#     version="0.1.0",
# )


# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=["http://localhost:3000"],
#     allow_credentials=True,
#     allow_methods=["*"],
#     allow_headers=["*"],
# )


# @app.get("/")
# def root():
#     return {
#         "name": "Food Desert Tool API",
#         "status": "running",
#     }


# @app.get("/api/health")
# def health_check():
#     return {
#         "status": "healthy",
#     }


# @app.get("/api/health/database")
# def database_health_check():
#     try:
#         with engine.connect() as connection:
#             database_name = connection.execute(
#                 text("select current_database();")
#             ).scalar_one()

#             postgis_version = connection.execute(
#                 text(
#                     """
#                     select extversion
#                     from pg_extension
#                     where extname = 'postgis';
#                     """
#                 )
#             ).scalar_one_or_none()

#         return {
#             "status": "healthy",
#             "database": database_name,
#             "postgis": postgis_version,
#         }

#     except Exception:
#         raise HTTPException(
#             status_code=500,
#             detail="Database connection failed.",
#         )