"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import ResourceMap from "@/components/ResourceMap";
import MobileDistributions from "@/components/MobileDistributions";
import ResourceExplorer from "@/components/ResourceExplorer";

import { geocodeAddress, getFoodAccess, getNearbyResources } from "@/lib/api";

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


export default function Home() {
  // ----------------------------------
  // Location state
  // ----------------------------------

  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);

  const [locationLoading, setLocationLoading] = useState(false);

  const [locationError, setLocationError] = useState<string | null>(null);

  // ----------------------------------
  // Food-access state
  // ----------------------------------

  const [foodAccess, setFoodAccess] = useState<FoodAccessResult | null>(null);

  const [foodLoading, setFoodLoading] = useState(false);

  const [foodError, setFoodError] = useState<string | null>(null);

  // ----------------------------------
  // Retry keys to force re-rendering of child components when location changes
  // ----------------------------------
  const [foodRetryKey, setFoodRetryKey] = useState(0);
  const [resourcesRetryKey, setResourcesRetryKey] = useState(0);

  // ----------------------------------
  // Resource state
  // ----------------------------------

  const [resources, setResources] = useState<NearbyResource[]>([]);

  const [resourcesLoading, setResourcesLoading] = useState(false);

  const [resourcesError, setResourcesError] = useState<string | null>(null);

  // ----------------------------------
  // Filter state
  // ----------------------------------

  const [resourceFilter, setResourceFilter] = useState<ResourceFilter>("ALL");

  const [radius, setRadius] = useState<SearchRadius>(10);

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
          coordinates.longitude,
        );

        if (!cancelled) {
          setFoodAccess(result);
        }
      } catch (error) {
        if (!cancelled) {
          setFoodError(
            error instanceof Error
              ? error.message
              : "Food-access information is unavailable.",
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
  }, [coordinates, foodRetryKey]);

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
            type: resourceFilter === "ALL" ? undefined : resourceFilter,
            limit: 50,
          },
        );

        if (!cancelled) {
          setResources(results);
        }
      } catch (error) {
        if (!cancelled) {
          setResourcesError(
            error instanceof Error
              ? error.message
              : "Unable to load nearby resources.",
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
  }, [coordinates, radius, resourceFilter, resourcesRetryKey]);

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
          : "Unable to look up that address. Please try again.",
      );
    } finally {
      if (requestId === locationRequestId.current) {
        setAddressLoading(false);
      }
    }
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
      setLocationError("Location access requires HTTPS or localhost.");
      return;
    }

    if (!navigator.geolocation) {
      setLocationError("Your browser does not support geolocation.");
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
            setLocationError("Location permission was denied.");
            break;

          case 2:
            setLocationError("Your location is currently unavailable.");
            break;

          case 3:
            setLocationError("The location request timed out.");
            break;

          default:
            setLocationError("Unable to determine your location.");
        }
      },

      {
        enableHighAccuracy: false,
        timeout: 60000,
        maximumAge: 300000,
      },
    );
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        {/* Header */}

        <header className="mb-10">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            Food Access Finder
          </h1>

          <p className="mt-3 max-w-2xl text-gray-600">Find nearby SNAP retailers, food pantries, food banks, and upcoming food distributions. Explore food access in your area.</p>
        </header>

        <nav aria-label="Page sections" className="mb-6 flex flex-wrap gap-2 text-sm">
          {coordinates && (
            <>
              <a href="#resource-map" className="rounded-full border border-gray-300 bg-white px-4 py-2.5 font-semibold text-gray-800 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-blue-700">Map</a>
              <a href="#nearby-resources" className="rounded-full border border-gray-300 bg-white px-4 py-2.5 font-semibold text-gray-800 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-blue-700">Resources</a>
              <a href="#mobile-events" className="rounded-full border border-gray-300 bg-white px-4 py-2.5 font-semibold text-gray-800 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-blue-700">Distributions</a>
            </>
          )}
        </nav>

        {/* Search and filters */}

        <section id="search-resources" className="rounded-2xl bg-white p-6 shadow-sm">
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
                placeholder="901 S Blake St, Pine Bluff, AR 71603"
                autoComplete="street-address"
                minLength={5}
                maxLength={100}
                required
                className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white p-3 text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              />

              <button
                type="submit"
                disabled={addressLoading || !addressQuery.trim()}
                className="rounded-lg bg-blue-700 px-5 py-3 font-medium text-white disabled:opacity-50"
              >
                {addressLoading ? "Finding address..." : "Search Address"}
              </button>
            </div>

            <p className="mt-2 text-sm text-gray-500">Enter a street address to find nearby food resources. ZIP code is optional.</p>

            {addressError && (
              <p
                role="alert"
                className="mt-3 rounded-lg bg-red-50 p-4 text-red-700"
              >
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
                  setResourceFilter(event.target.value as ResourceFilter)
                }
                className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <option value="ALL">All Resources</option>

                <option value="FOOD_PANTRY">Food Pantries</option>

                <option value="FOOD_BANK">Food Bank Facilities</option>

                <option value="SNAP_RETAILER">SNAP Retailers</option>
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
                  setRadius(Number(event.target.value) as SearchRadius)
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

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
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
          </div>

          {locationError && (
  <p
    role="alert"
    className="mt-4 rounded-lg bg-red-50 p-4 text-red-700"
  >
    {locationError}
  </p>
)}
        </section>

        {/* CLEANUP_PUBLIC_UI_V1: location confirmation without debug information */}
        {coordinates && (
          <section className="mt-8 rounded-2xl bg-white p-4 shadow-sm sm:p-6" aria-labelledby="selected-location-heading">
            <h2 id="selected-location-heading" className="text-lg font-semibold text-gray-900">Your search area</h2>
            <p className="mt-2 text-gray-700">
              {matchedAddress || "Using your current location"}
            </p>
          </section>
        )}

        {/* Food-access status */}

        {coordinates && (
          <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-gray-900">
              Food Access Status
            </h2>

            <p className="mt-2 text-sm text-gray-600">USDA food-access classification for the selected Census tract.</p>

            {foodLoading && (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 flex items-center gap-3 rounded-lg bg-blue-50 p-4 text-blue-900"
              >
                <span
                  aria-hidden="true"
                  className="h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-700"
                />
                Checking food-access information...
              </div>
            )}

            {!foodLoading && foodError && (
              <div 
                role="alert"
                className="mt-4 rounded-lg bg-gray-100 p-4">
                <p className="font-semibold text-gray-900">
                  Food-access status unavailable
                </p>

                <p className="mt-2 text-gray-600">{foodError}</p>

                <p className="mt-2 text-sm text-gray-600">
                  You can still search for nearby food resources.
                </p>

                <button
                  type="button"
                  onClick={() => setFoodRetryKey((value) => value + 1)}
                  className="mt-4 rounded-lg bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  Try Again
                </button>
              </div>
            )}

            {!foodLoading && foodAccess && (
              <>
                <div
                  className={`mt-4 rounded-lg p-4 ${
                    foodAccess.isFoodDesert ? "bg-amber-50" : "bg-gray-100"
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

                <details className="mt-4 text-sm text-gray-600">
                  <summary className="cursor-pointer font-semibold text-blue-700">How this result was determined</summary>
                  <div className="mt-3 space-y-2">
                  <p>
                    <strong>Area:</strong> {foodAccess.areaName}
                  </p>
                  <p>
                    <strong>Census Tract:</strong> {foodAccess.tractId ?? "N/A"}
                  </p>
                  {foodAccess.source && (
                    <p>
                      <strong>Data Source:</strong> {foodAccess.source}
                    </p>
                  )}
                  {foodAccess.sourceYear != null && (
                    <p>
                      <strong>Data Year:</strong> {foodAccess.sourceYear}
                    </p>
                  )}
                  {foodAccess.indicator && (
                    <p>
                      <strong>USDA Indicator:</strong> {foodAccess.indicator}
                    </p>
                  )}
                </div>
                </details>
                <p className="mt-4 text-sm text-gray-600">
                  This is a tract-level result for one USDA indicator. Not being
                  flagged does not guarantee adequate food access.
                </p>
              </>
            )}
          </section>
        )}

        {/* Interactive map */}

        {coordinates && (
          <section id="resource-map" className="mt-8 rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-2xl font-semibold text-gray-900">
              Resource Map
            </h2>

            <p className="mb-4 mt-2 text-gray-600">Select a map marker to view a location and open directions.</p>

            <div className="overflow-hidden rounded-xl">
              <ResourceMap
                latitude={coordinates.latitude}
                longitude={coordinates.longitude}
                resources={resources}
              />
            </div>
          </section>
        )}

        {/* Nearby resource cards: interactive explorer with directions */}
        {coordinates && (
          <ResourceExplorer
            key={`${coordinates.latitude}-${coordinates.longitude}-${radius}-${resourceFilter}`}
            latitude={coordinates.latitude}
            longitude={coordinates.longitude}
            radius={radius}
            resources={resources}
            loading={resourcesLoading}
            error={resourcesError}
            onRetry={() => setResourcesRetryKey((value) => value + 1)}
          />
        )}

        {/* Mobile distributions */}
        <div id="mobile-events" className="scroll-mt-6">
        {coordinates && (
          <MobileDistributions
            latitude={coordinates.latitude}
            longitude={coordinates.longitude}
            radius={radius}
          />
        )}
        </div>
      </div>
    </main>
  );
}
