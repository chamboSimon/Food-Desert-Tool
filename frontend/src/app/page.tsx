"use client";
// This page uses browser location access and interactive state, so it runs as a client component.
import ResourceMap from "@/components/ResourceMap";

import { useState } from "react";

import { getFoodAccess, getNearbyResources } from "@/lib/api";

import type { FoodAccessResult, NearbyResource } from "@/types/api";

type Coordinates = {
  latitude: number;
  longitude: number;
};

// A fixed location makes the mock-data demo repeatable without needing browser location permission.
const TEST_LOCATION: Coordinates = {
  latitude: 34.22,
  longitude: -92.05,
};

export default function Home() {
  // Keep the selected location, API results, and request status in state so the UI updates together.
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);

  const [foodAccess, setFoodAccess] = useState<FoodAccessResult | null>(null);

  const [resources, setResources] = useState<NearbyResource[]>([]);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);

  async function searchLocation(location: Coordinates) {
    setLoading(true);
    setError(null);

    try {
      // These lookups use the same coordinates but do not depend on each other, so start both at once.
      const [foodAccessResult, nearbyResources] = await Promise.all([
        getFoodAccess(location.latitude, location.longitude),

        getNearbyResources(location.latitude, location.longitude, {
          radius: 10,
        }),
      ]);

      // Only publish the new results after both requests succeed, keeping them tied to one location.
      setCoordinates(location);
      setFoodAccess(foodAccessResult);
      setResources(nearbyResources);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Something went wrong while searching.");
      }

      // Clear previous results so a failed search does not leave an old classification or resource list.
      setFoodAccess(null);
      setResources([]);
    } finally {
      setLoading(false);
    }
  }

  function useTestLocation() {
    searchLocation(TEST_LOCATION);
  }

  function useCurrentLocation() {
    setError(null);

    // Browsers restrict location access to secure pages (including localhost during development).
    if (!window.isSecureContext) {
      setError("Location access requires a secure connection or localhost.");
      return;
    }

    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser.");
      return;
    }

    setLoading(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const location = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };

        console.log("Geolocation success latitude:", location.latitude);

        console.log("Geolocation success longitude:", location.longitude);

        searchLocation(location);
      },

      (geolocationError) => {
        setLoading(false);

        // Use console.log instead of console.error
        // so Next.js doesn't display its error overlay.
        console.log("Geolocation error code:", geolocationError.code);

        console.log("Geolocation error message:", geolocationError.message);

        // Translate browser error codes into messages that explain how the user can recover.
        switch (geolocationError.code) {
          case 1:
            setError(
              "Location permission was denied. Please allow location access for localhost in your browser and macOS settings.",
            );
            break;

          case 2:
            setError(
              "Your location is currently unavailable. Make sure Location Services are enabled on your Mac.",
            );
            break;

          case 3:
            setError("The location request timed out. Please try again.");
            break;

          default:
            setError(
              `Unable to determine your current location. Error code: ${geolocationError.code}`,
            );
        }
      },

      {
        // Allow a recent cached position and avoid requiring high accuracy for this area-level search.
        enableHighAccuracy: false,
        timeout: 20000,
        maximumAge: 60000,
      },
    );
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-5xl px-6 py-12">
        <header className="mb-10">
          <h1 className="text-4xl font-bold tracking-tight text-gray-900">
            Food Access Finder
          </h1>

          <p className="mt-3 max-w-2xl text-gray-600">
            Check food access for your location and find nearby food resources.
          </p>
        </header>

        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-gray-900">
            Find resources near you
          </h2>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={useCurrentLocation}
              disabled={loading}
              className="rounded-lg bg-gray-900 px-5 py-3 font-medium text-white disabled:opacity-50"
            >
              Use My Current Location
            </button>

            <button
              type="button"
              onClick={useTestLocation}
              disabled={loading}
              className="rounded-lg border border-gray-300 px-5 py-3 font-medium text-gray-800 disabled:opacity-50"
            >
              Use Mock Test Location
            </button>
          </div>

          {loading && <p className="mt-5 text-gray-600">Searching...</p>}

          {error && (
            <div className="mt-5 rounded-lg bg-red-50 p-4 text-red-700">
              {error}
            </div>
          )}
        </section>

        {coordinates && (
          <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold">Selected Location</h2>

            <p className="mt-2 text-gray-600">
              Latitude: {coordinates.latitude.toFixed(5)}
            </p>

            <p className="text-gray-600">
              Longitude: {coordinates.longitude.toFixed(5)}
            </p>
          </section>
        )}

        {foodAccess && (
          <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold">Food Access Status</h2>

            <div className="mt-4">
              {foodAccess.isFoodDesert ? (
                <div className="rounded-lg bg-amber-50 p-4">
                  <p className="font-semibold text-amber-900">
                    Limited Food Access Area
                  </p>

                  <p className="mt-1 text-amber-800">
                    The selected location falls within an area classified as
                    having limited food access.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg bg-green-50 p-4">
                  <p className="font-semibold text-green-900">
                    Adequate Food Access
                  </p>

                  <p className="mt-1 text-green-800">
                    The selected location is not classified as a limited-access
                    area in the current dataset.
                  </p>
                </div>
              )}
            </div>

            <dl className="mt-5 grid gap-3 text-sm">
              <div>
                <dt className="font-medium text-gray-900">Area</dt>

                <dd className="text-gray-600">{foodAccess.areaName}</dd>
              </div>

              <div>
                <dt className="font-medium text-gray-900">Classification</dt>

                <dd className="text-gray-600">{foodAccess.classification}</dd>
              </div>

              <div>
                <dt className="font-medium text-gray-900">Tract</dt>

                <dd className="text-gray-600">{foodAccess.tractId ?? "N/A"}</dd>
              </div>
            </dl>
          </section>
        )}

        {coordinates && (
          <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm">
            <div className="mb-4">
              <h2 className="text-2xl font-semibold text-gray-900">
                Resource Map
              </h2>

              <p className="mt-1 text-gray-600">
                Your location and nearby food resources.
              </p>
            </div>

            <div className="overflow-hidden rounded-xl">
              <ResourceMap
                latitude={coordinates.latitude}
                longitude={coordinates.longitude}
                resources={resources}
              />
            </div>
          </section>
        )}
        {resources.length > 0 && (
          <section className="mt-8">
            <div className="mb-4">
              <h2 className="text-2xl font-semibold text-gray-900">
                Nearby Resources
              </h2>

              <p className="mt-1 text-gray-600">
                {resources.length} resources found within the search radius.
              </p>
            </div>

            <div className="grid gap-4">
              {resources.map((resource) => (
                <article
                  key={resource.id}
                  className="rounded-2xl bg-white p-6 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">
                        {resource.name}
                      </h3>

                      <p className="mt-1 text-sm font-medium text-gray-500">
                        {formatResourceType(resource.resourceType)}
                      </p>
                    </div>

                    <span className="whitespace-nowrap rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-700">
                      {resource.distanceMiles.toFixed(2)} mi
                    </span>
                  </div>

                  {resource.address && (
                    <p className="mt-4 text-gray-600">
                      {resource.address}

                      {resource.city && `, ${resource.city}`}

                      {resource.state && `, ${resource.state}`}
                    </p>
                  )}

                  {resource.hours && (
                    <p className="mt-2 text-sm text-gray-600">
                      Hours: {resource.hours}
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

// Turn the API category codes into readable labels for the resource cards.
function formatResourceType(type: NearbyResource["resourceType"]) {
  switch (type) {
    case "FOOD_PANTRY":
      return "Food Pantry";

    case "FOOD_BANK":
      return "Food Bank";

    case "SNAP_RETAILER":
      return "SNAP Retailer";
  }
}
