-- After the reviewed import succeeds:
SELECT resource_type, verification_status, COUNT(*) AS total
FROM public.assistance_sites
GROUP BY resource_type, verification_status
ORDER BY resource_type, verification_status;

SELECT site_id, name, street_address, city, phone, source_url,
       census_matched_address, source_reviewed_at
FROM public.assistance_sites
ORDER BY city, name;

-- Straight-line distance to the Pine Bluff example (miles).
SELECT name, resource_type, city, direct_service,
       ROUND((ST_Distance(location,
                ST_SetSRID(ST_MakePoint(-92.05,34.22),4326)::geography)/1609.344)::numeric, 2)
       AS distance_miles
FROM public.assistance_sites
ORDER BY distance_miles LIMIT 15;
