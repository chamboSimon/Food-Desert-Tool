from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.config import settings


# Reuse a small connection pool; pre-ping checks that a connection is still usable before checkout.
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=5,
)


SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
)

# Give each request its own session and always release it, even when a query fails.
def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()