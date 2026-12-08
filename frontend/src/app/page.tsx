"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import ResourceMap from "@/components/ResourceMap";

import {
  geocodeAddress,
  getFoodAccess,
  getNearbyResources,
} from "@/lib/api";

import type {
  FoodAccessResult,
  NearbyResource,
  ResourceType,
} from "@/types/api";

type Coordinates = {
  latitude: number;
  longitude: number;
};

type ResourceFilter = "ALL" | ResourceType;

type SearchRadius = 2 | 5 | 10 | 25;

const TEST_LOCATION: Coordinates = {
  latitude: 34.22,
  longitude: -92.05,
};

export default function Home() {
  // ----------------------------------
  // Location state
  // ----------------------------------

  const [coordinates, setCoordinates] =
    useState<Coordinates | null>(null);

  const [locationLoading, setLocationLoading] =
    useState(false);

  const [locationError, setLocationError] =
    useState<string | null>(null);

  // ----------------------------------
  // Food-access state
  // ----------------------------------

  const [foodAccess, setFoodAccess] =
    useState<FoodAccessResult | null>(null);

  const [foodLoading, setFoodLoading] =
    useState(false);

  const [foodError, setFoodError] =
    useState<string | null>(null);

  // ----------------------------------
  // Resource state
  // ----------------------------------

  const [resources, setResources] =
    useState<NearbyResource[]>([]);

  const [resourcesLoading, setResourcesLoading] =
    useState(false);

  const [resourcesError, setResourcesError] =
    useState<string | null>(null);

  // ----------------------------------
  // Filter state
  // ----------------------------------

  const [resourceFilter, setResourceFilter] =
    useState<ResourceFilter>("ALL");

  const [radius, setRadius] =
    useState<SearchRadius>(10);

  // Address search uses the same coordinates-based flow as browser GPS.
  const [addressQuery, setAddressQuery] = useState("");
  const [addressLoading, setAddressLoading] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [matchedAddress, setMatchedAddress] = useState<string | null>(null);

  // Ignore late responses if a different location is selected meanwhile.
  const locationRequestId = useRef(0);

  // ----------------------------------
  // Food-access search
  // Runs only when location changes
  // ----------------------------------

  useEffect(() => {
    if (!coordinates) return;

    let cancelled = false;

    async function loadFoodAccess() {
      if (!coordinates) return;

      setFoodLoading(true);
      setFoodAccess(null);
      setFoodError(null);

      try {
        const result = await getFoodAccess(
          coordinates.latitude,
          coordinates.longitude
        );

        if (!cancelled) {
          setFoodAccess(result);
        }
      } catch (error) {
        if (!cancelled) {
          setFoodError(
            error instanceof Error
              ? error.message
              : "Food-access information is unavailable."
          );
        }
      } finally {
        if (!cancelled) {
          setFoodLoading(false);
        }
      }
    }

    void loadFoodAccess();

    return () => {
      cancelled = true;
    };
  }, [coordinates]);

  // ----------------------------------
  // Resource search
  // Runs when location or filters change
  // ----------------------------------

  useEffect(() => {
    if (!coordinates) return;

    let cancelled = false;

    async function loadResources() {
      if (!coordinates) return;

      setResourcesLoading(true);
      setResourcesError(null);
      setResources([]);

      try {
        const results = await getNearbyResources(
          coordinates.latitude,
          coordinates.longitude,
          {
            radius,
            type:
              resourceFilter === "ALL"
                ? undefined
                : resourceFilter,
            limit: 50,
          }
        );

        if (!cancelled) {
          setResources(results);
        }
      } catch (error) {
        if (!cancelled) {
          setResourcesError(
            error instanceof Error
              ? error.message
              : "Unable to load nearby resources."
          );
        }
      } finally {
        if (!cancelled) {
          setResourcesLoading(false);
        }
      }
    }

    void loadResources();

    return () => {
      cancelled = true;
    };
  }, [coordinates, radius, resourceFilter]);

  // ----------------------------------
  // Address search
  // ----------------------------------

  async function handleAddressSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const address = addressQuery.trim();
    if (!address) return;

    const requestId = ++locationRequestId.current;

    setAddressLoading(true);
    setAddressError(null);
    setLocationError(null);
    setLocationLoading(false);

    try {
      const match = await geocodeAddress(address);

      if (requestId !== locationRequestId.current) return;

      setMatchedAddress(match.matchedAddress);
      setCoordinates({
        latitude: match.latitude,
        longitude: match.longitude,
      });
    } catch (error) {
      if (requestId !== locationRequestId.current) return;

      setAddressError(
        error instanceof Error
          ? error.message
          : "Unable to look up that address. Please try again."
      );
    } finally {
      if (requestId === locationRequestId.current) {
        setAddressLoading(false);
      }
    }
  }

  // ----------------------------------
  // Mock location
  // ----------------------------------

  function handleMockLocation() {
    locationRequestId.current += 1;
    setAddressLoading(false);
    setAddressError(null);
    setMatchedAddress(null);
    setLocationLoading(false);
    setLocationError(null);
    setCoordinates({ ...TEST_LOCATION });
  }

  // ----------------------------------
  // Browser geolocation
  // ----------------------------------

  function handleCurrentLocation() {
    const requestId = ++locationRequestId.current;
    setAddressLoading(false);
    setAddressError(null);
    setLocationError(null);

    if (!window.isSecureContext) {
      setLocationError(
        "Location access requires HTTPS or localhost."
      );
      return;
    }

    if (!navigator.geolocation) {
      setLocationError(
        "Your browser does not support geolocation."
      );
      return;
    }

    setLocationLoading(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (requestId !== locationRequestId.current) return;

        setMatchedAddress(null);
        setCoordinates({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });

        setLocationLoading(false);
      },

      (error) => {
        if (requestId !== locationRequestId.current) return;

        setLocationLoading(false);

        switch (error.code) {
          case 1:
            setLocationError(
              "Location permission was denied."
            );
            break;

          case 2:
            setLocationError(
              "Your location is currently unavailable."
            );
            break;

          case 3:
            setLocationError(
              "The location request timed out."
            );
            break;

          default:
            setLocationError(
              "Unable to determine your location."
            );
        }
      },

      {
        enableHighAccuracy: false,
        timeout: 60000,
        maximumAge: 300000,
      }
    );
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-5xl px-6 py-12">

        {/* Header */}

        <header className="mb-10">
          <h1 className="text-4xl font-bold text-gray-900">
            Food Access Finder
          </h1>

          <p className="mt-3 text-gray-600">
            Check USDA food-access classifications and find real
            SNAP-authorized retailers near a selected location.
          </p>
        </header>

        {/* Search and filters */}

        <section className="rounded-2xl bg-white p-6 shadow-sm">

          <h2 className="text-xl font-semibold text-gray-900">
            Find resources near you
          </h2>

          {/* Enter a complete U.S. street address */}
          <form onSubmit={handleAddressSearch} className="mt-5">
            <label
              htmlFor="address-search"
              className="block text-sm font-medium text-gray-700"
            >
              Search by Street Address
            </label>

            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <input
                id="address-search"
                name="address"
                type="search"
                value={addressQuery}
                onChange={(event) => setAddressQuery(event.target.value)}
                placeholder="4600 Silver Hill Rd, Washington, DC 20233"
                autoComplete="street-address"
                minLength={5}
                maxLength={100}
                required
                className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white p-3 text-gray-900"
              />

              <button
                type="submit"
                disabled={addressLoading || !addressQuery.trim()}
                className="rounded-lg bg-blue-700 px-5 py-3 font-medium text-white disabled:opacity-50"
              >
                {addressLoading ? "Finding address..." : "Search Address"}
              </button>
            </div>

            <p className="mt-2 text-sm text-gray-500">
              Enter a U.S. street number, street, city, and state.
              ZIP code is optional.
            </p>

            {addressError && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 p-4 text-red-700">
                {addressError}
              </p>
            )}
          </form>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">

            <div>
              <label
                htmlFor="resource-type"
                className="mb-2 block text-sm font-medium text-gray-700"
              >
                Resource Type
              </label>

              <select
                id="resource-type"
                value={resourceFilter}
                onChange={(event) =>
                  setResourceFilter(
                    event.target.value as ResourceFilter
                  )
                }
                className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900"
              >
                
                <option value="ALL">
                  All Resources
                </option>

                <option value="FOOD_PANTRY">
                  Food Pantries
                </option>

                <option value="FOOD_BANK">
                  Food Bank Facilities
                </option>

                <option value="SNAP_RETAILER">
                  SNAP Retailers
                </option>

              </select>
            </div>

            <div>
              <label
                htmlFor="search-radius"
                className="mb-2 block text-sm font-medium text-gray-700"
              >
                Search Radius
              </label>

              <select
                id="search-radius"
                value={radius}
                onChange={(event) =>
                  setRadius(
                    Number(event.target.value) as SearchRadius
                  )
                }
                className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900"
              >
                <option value={2}>2 miles</option>
                <option value={5}>5 miles</option>
                <option value={10}>10 miles</option>
                <option value={25}>25 miles</option>
              </select>
            </div>

          </div>

          <div className="mt-5 flex flex-wrap gap-3">

            <button
              type="button"
              onClick={handleCurrentLocation}
              disabled={locationLoading}
              className="rounded-lg bg-gray-900 px-5 py-3 font-medium text-white disabled:opacity-50"
            >
              {locationLoading
                ? "Finding your location..."
                : "Use My Current Location"}
            </button>

            <button
              type="button"
              onClick={handleMockLocation}
              className="rounded-lg border border-gray-300 px-5 py-3 font-medium text-gray-800"
            >
              Use Pine Bluff Test Location
            </button>

          </div>

          {locationError && (
            <p className="mt-4 rounded-lg bg-red-50 p-4 text-red-700">
              {locationError}
            </p>
          )}

        </section>

        {/* Selected location */}

        {coordinates && (
          <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm">

            <h2 className="text-xl font-semibold text-gray-900">
              Selected Location
            </h2>

            {matchedAddress && (
              <p className="mt-3 text-gray-700">
                <strong>Matched address:</strong> {matchedAddress}
              </p>
            )}

            <p className="mt-3 text-gray-600">
              Latitude: {coordinates.latitude.toFixed(5)}
            </p>

            <p className="text-gray-600">
              Longitude: {coordinates.longitude.toFixed(5)}
            </p>

          </section>
        )}

        {/* Food-access status */}

        {coordinates && (
          <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm">

            <h2 className="text-xl font-semibold text-gray-900">
              Food Access Status
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              Food-access classification: USDA ERS 2025 SNAP-authorized
              Retailer Access Map (2020 Census tract geography).
            </p>

            {foodLoading && (
              <p className="mt-4 text-gray-600">
                Checking food-access information...
              </p>
            )}

            {!foodLoading && foodError && (
              <div className="mt-4 rounded-lg bg-gray-100 p-4">
                <p className="font-semibold text-gray-900">
                  Food-access status unavailable
                </p>

                <p className="mt-2 text-gray-600">
                  {foodError}
                </p>

                <p className="mt-2 text-sm text-gray-600">
                  You can still search for nearby food resources.
                </p>
              </div>
            )}

            {!foodLoading && foodAccess && (
              <>
                <div
                  className={`mt-4 rounded-lg p-4 ${
                    foodAccess.isFoodDesert
                      ? "bg-amber-50"
                      : "bg-gray-100"
                  }`}
                >
                  <p className="font-semibold text-gray-900">
                    {foodAccess.isFoodDesert
                      ? "USDA: Low-Income and Low-Access Tract"
                      : "Not Flagged by the Selected USDA Measure"}
                  </p>
                  <p className="mt-2 text-sm text-gray-700">
                    {foodAccess.classification}
                  </p>
                </div>

                <div className="mt-4 space-y-2 text-gray-600">
                  <p>
                    <strong>Area:</strong>{" "}
                    {foodAccess.areaName}
                  </p>
                  <p>
                    <strong>Census Tract:</strong>{" "}
                    {foodAccess.tractId ?? "N/A"}
                  </p>
                  {foodAccess.source && (
                    <p>
                      <strong>Data Source:</strong>{" "}
                      {foodAccess.source}
                    </p>
                  )}
                  {foodAccess.sourceYear != null && (
                    <p>
                      <strong>Data Year:</strong>{" "}
                      {foodAccess.sourceYear}
                    </p>
                  )}
                  {foodAccess.indicator && (
                    <p>
                      <strong>USDA Indicator:</strong>{" "}
                      {foodAccess.indicator}
                    </p>
                  )}
                </div>
                <p className="mt-4 text-sm text-gray-600">
                  This is a tract-level result for one USDA indicator.
                  Not being flagged does not guarantee adequate food access.
                </p>
              </>
            )}

          </section>
        )}

        {/* Interactive map */}

        {coordinates && (
          <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm">

            <h2 className="text-2xl font-semibold text-gray-900">
              Resource Map
            </h2>

            <p className="mb-4 mt-2 text-gray-600">
              Map markers show real USDA-listed SNAP-authorized retailers
              for the selected area. Store details may change.
            </p>

            <div className="overflow-hidden rounded-xl">
              <ResourceMap
                latitude={coordinates.latitude}
                longitude={coordinates.longitude}
                resources={resources}
              />
            </div>

          </section>
        )}

        {/* Nearby resource cards */}

        {coordinates && (
          <section className="mt-8">

            <h2 className="text-2xl font-semibold text-gray-900">
              Nearby Resources
            </h2>

            
            <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              SNAP retailer locations come from USDA FNS.
              Food pantry and food bank locations come from
              reviewed directory listings. Pantry hours and
              services are not independently confirmed.
              Please contact organizations before visiting.
              Some food bank facilities may not provide
              direct public food pickup.
            </p>


            {resourcesLoading && (
              <p className="mt-4 text-gray-600">
                Searching for nearby resources...
              </p>
            )}

            {!resourcesLoading && resourcesError && (
              <div className="mt-4 rounded-lg bg-red-50 p-4 text-red-700">
                {resourcesError}
              </div>
            )}

            {!resourcesLoading && !resourcesError && (
              <p className="mt-2 text-gray-600">
                {resources.length} resources found within{" "}
                {radius} miles (straight-line distance).
              </p>
            )}

            {!resourcesLoading &&
              !resourcesError &&
              resources.length === 0 && (
                <p className="mt-4 rounded-lg bg-white p-6 text-gray-600">
                  No resources were found in the imported dataset
                  for this location and radius. Try increasing the radius.
                  Data is currently limited to Arkansas.
                </p>
              )}

            <div className="mt-5 grid gap-4">

              {!resourcesLoading &&
                !resourcesError &&
                resources.map((resource) => (
                  <article
                    key={resource.id}
                    className="rounded-2xl bg-white p-6 shadow-sm"
                  >

                    <div className="flex items-start justify-between gap-4">

                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">
                          {resource.name}
                        </h3>

                        <p className="mt-1 text-sm text-gray-500">
                          {formatResourceType(
                            resource.resourceType
                          )}
                          {resource.storeType ? ` · ${resource.storeType}` : ""}
                        </p>
                      </div>

                      <span className="whitespace-nowrap rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
                        {resource.distanceMiles.toFixed(2)} mi
                      </span>

                    </div>

                    {resource.address && (
                      <p className="mt-4 text-gray-600">
                        {[
                          resource.address,
                          resource.city,
                          resource.state,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    )}

                    {resource.source && (
                      <p className="mt-2 text-xs text-gray-500">
                        Source: {resource.source}
                      </p>
                    )}

                    {resource.hours && (
                      <p className="mt-2 text-sm text-gray-600">
                        Hours: {resource.hours}
                      </p>
                    )}

                    {resource.phone && (
                      <p className="mt-2 text-sm text-gray-600">
                        Phone: {resource.phone}
                      </p>
                    )}

                  </article>
                ))}

            </div>

          </section>
        )}

      </div>
    </main>
  );
}

function formatResourceType(
  type: NearbyResource["resourceType"]
) {
  switch (type) {
    case "FOOD_PANTRY":
      return "Food Pantry";

    case "FOOD_BANK":
      return "Food Bank";

    case "SNAP_RETAILER":
      return "SNAP Retailer";
  }
}
