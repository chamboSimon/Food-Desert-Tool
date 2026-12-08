-- Step 10D: actual directory-listed pantry and food bank locations.
-- Separate from mock public.food_resources and actual public.snap_retailers.
-- Run in Supabase SQL Editor BEFORE importing.
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS public.assistance_sites (
    site_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    resource_type TEXT NOT NULL CHECK (resource_type IN ('FOOD_PANTRY','FOOD_BANK')),
    street_address TEXT NOT NULL,
    city TEXT NOT NULL,
    state CHAR(2) NOT NULL,
    zip_code TEXT,
    phone TEXT,
    source_name TEXT NOT NULL,
    source_url TEXT NOT NULL,
    source_reviewed_at DATE NOT NULL,
    verification_status TEXT NOT NULL CHECK (verification_status IN ('directory_listed','organization_listed','operator_confirmed')),
    direct_service BOOLEAN NOT NULL DEFAULT FALSE,
    service_note TEXT,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    location geography(Point, 4326) NOT NULL,
    census_matched_address TEXT NOT NULL,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS assistance_sites_location_gix
    ON public.assistance_sites USING GIST (location);
CREATE INDEX IF NOT EXISTS assistance_sites_type_idx
    ON public.assistance_sites (resource_type);

ALTER TABLE public.assistance_sites ENABLE ROW LEVEL SECURITY;
-- Backend reads using existing trusted DATABASE_URL; no anonymous RLS policy added.
