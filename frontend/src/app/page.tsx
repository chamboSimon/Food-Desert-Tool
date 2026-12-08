"use client";

import { useEffect, useState } from "react";

import ResourceMap from "@/components/ResourceMap";

import {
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
  // Mock location
  // ----------------------------------

  function handleMockLocation() {
    setLocationError(null);
    setCoordinates({ ...TEST_LOCATION });
  }

  // ----------------------------------
  // Browser geolocation
  // ----------------------------------

  function handleCurrentLocation() {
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
        setCoordinates({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });

        setLocationLoading(false);
      },

      (error) => {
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
            Check food access and find nearby food
            assistance resources.
          </p>
        </header>

        {/* Search and filters */}

        <section className="rounded-2xl bg-white p-6 shadow-sm">

          <h2 className="text-xl font-semibold text-gray-900">
            Find resources near you
          </h2>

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
                  Food Banks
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
              Use Mock Test Location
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
                      : "bg-green-50"
                  }`}
                >
                  <p className="font-semibold text-gray-900">
                    {foodAccess.isFoodDesert
                      ? "Limited Food Access Area"
                      : "Adequate Food Access"}
                  </p>
                </div>

                <div className="mt-4 space-y-2 text-gray-600">
                  <p>
                    <strong>Area:</strong>{" "}
                    {foodAccess.areaName}
                  </p>

                  <p>
                    <strong>Classification:</strong>{" "}
                    {foodAccess.classification}
                  </p>

                  <p>
                    <strong>Tract:</strong>{" "}
                    {foodAccess.tractId ?? "N/A"}
                  </p>
                </div>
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
              View your selected location and nearby resources.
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
                {radius} miles.
              </p>
            )}

            {!resourcesLoading &&
              !resourcesError &&
              resources.length === 0 && (
                <p className="mt-4 rounded-lg bg-white p-6 text-gray-600">
                  No matching resources were found.
                  Try increasing the radius or choosing
                  a different resource type.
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
