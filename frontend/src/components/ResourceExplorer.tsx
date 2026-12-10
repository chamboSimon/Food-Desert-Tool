"use client";

import { useMemo, useState } from "react";
import type { NearbyResource } from "@/types/api";

type Props = {
  latitude: number;
  longitude: number;
  radius: number;
  resources: NearbyResource[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
};

type RoadRoute = { distanceMiles: number; durationMinutes: number; source: string };
type RoadLookup = { status: "loading" | "ready" | "error"; route?: RoadRoute; message?: string };

const labels = {
  FOOD_PANTRY: "Food pantry",
  FOOD_BANK: "Food bank facility",
  SNAP_RETAILER: "SNAP retailer",
} as const;

const categoryStyles = {
  FOOD_PANTRY: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  FOOD_BANK: "bg-violet-50 text-violet-800 ring-violet-200",
  SNAP_RETAILER: "bg-orange-50 text-orange-800 ring-orange-200",
} as const;

function mapsUrls(resource: NearbyResource) {
  // Deliberately omit origin: directions start from the person's actual device
  // position, not from a searched address or the Pine Bluff test location.
  const destination = `${resource.latitude},${resource.longitude}`;
  const google = new URL("https://www.google.com/maps/dir/");
  google.search = new URLSearchParams({ api: "1", destination, travelmode: "driving" }).toString();
  const apple = new URL("https://maps.apple.com/");
  apple.search = new URLSearchParams({ daddr: destination, dirflg: "d" }).toString();
  return { google: google.toString(), apple: apple.toString() };
}

function safeHttpUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export default function ResourceExplorer({
  latitude,
  longitude,
  radius,
  resources,
  loading,
  error,
  onRetry,
}: Props) {
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<"nearest" | "name">("nearest");
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [roadLookups, setRoadLookups] = useState<Record<string, RoadLookup>>({});

  const counts = useMemo(() => ({
    pantries: resources.filter((r) => r.resourceType === "FOOD_PANTRY").length,
    banks: resources.filter((r) => r.resourceType === "FOOD_BANK").length,
    snap: resources.filter((r) => r.resourceType === "SNAP_RETAILER").length,
  }), [resources]);

  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const filtered = resources.filter((r) =>
      !term || [r.name, r.address, r.city, r.storeType, labels[r.resourceType]]
        .some((part) => part?.toLocaleLowerCase().includes(term))
    );
    return [...filtered].sort((a, b) =>
      order === "name"
        ? a.name.localeCompare(b.name)
        : a.distanceMiles - b.distanceMiles
    );
  }, [query, order, resources]);

  async function calculateRoute(resource: NearbyResource) {
    const id = String(resource.id);
    if (roadLookups[id]?.status === "loading") return;
    setRoadLookups((prior) => ({ ...prior, [id]: { status: "loading" } }));
    const params = new URLSearchParams({
      fromLat: String(latitude),
      fromLng: String(longitude),
      toLat: String(resource.latitude),
      toLng: String(resource.longitude),
    });
    try {
      const response = await fetch(`/api/road-route?${params.toString()}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Driving route is temporarily unavailable. Use a maps link below instead.");
      const data: RoadRoute = await response.json();
      if (!Number.isFinite(data.distanceMiles) || !Number.isFinite(data.durationMinutes)) {
        throw new Error("No usable driving route was returned.");
      }
      setRoadLookups((prior) => ({ ...prior, [id]: { status: "ready", route: data } }));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to calculate a driving route.";
      setRoadLookups((prior) => ({ ...prior, [id]: { status: "error", message } }));
    }
  }

  return (
    <section id="nearby-resources" className="mt-8 scroll-mt-6 space-y-5" aria-labelledby="resources-heading">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="resources-heading" className="text-2xl font-bold tracking-tight text-gray-900">Explore nearby resources</h2>
          <p className="mt-1 text-sm text-gray-600">Tap a resource to see details, driving distance, and directions.</p>
        </div>
        <a href="#resource-map" className="self-start rounded-lg border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-700">View resource map</a>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        Locations are from USDA SNAP data and reviewed organization directories. Hours and available services may change; call ahead. Food-bank facilities might not serve walk-in visitors.
      </div>

      {loading && (
        <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-xl bg-blue-50 p-4 text-blue-900">
          <span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-700" />
          Finding resources near your selected location…
        </div>
      )}
      {!loading && error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
          <p>{error}</p>
          <button type="button" onClick={onRetry} className="mt-3 rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Retry search</button>
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="Types of returned resources">
            <div className="rounded-xl bg-white p-3 text-center shadow-sm"><p className="text-2xl font-bold text-orange-700">{counts.snap}</p><p className="text-xs text-gray-600 sm:text-sm">SNAP retailers</p></div>
            <div className="rounded-xl bg-white p-3 text-center shadow-sm"><p className="text-2xl font-bold text-emerald-700">{counts.pantries}</p><p className="text-xs text-gray-600 sm:text-sm">Food pantries</p></div>
            <div className="rounded-xl bg-white p-3 text-center shadow-sm"><p className="text-2xl font-bold text-violet-700">{counts.banks}</p><p className="text-xs text-gray-600 sm:text-sm">Food banks</p></div>
          </div>

          <div className="grid gap-3 rounded-xl bg-white p-4 shadow-sm sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <label htmlFor="resource-list-search" className="mb-2 block text-sm font-semibold text-gray-800">Search these results</label>
              <input id="resource-list-search" type="search" placeholder="Name, city, address, or store type" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700" />
            </div>
            <div>
              <label htmlFor="resource-list-sort" className="mb-2 block text-sm font-semibold text-gray-800">Sort by</label>
              <select id="resource-list-sort" value={order} onChange={(e) => setOrder(e.target.value as "nearest" | "name")} className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
                <option value="nearest">Nearest first</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>
          </div>

          <p role="status" aria-live="polite" className="text-sm text-gray-700">
            <strong>{visible.length}</strong> of {resources.length} returned resources shown within {radius} miles (straight-line search radius).
            {resources.length >= 50 ? " Showing up to 50 results; narrow your search or resource type to see different locations." : ""}
          </p>

          {resources.length === 0 && (
            <div className="rounded-xl border bg-white p-5 text-gray-700">No listed resources were found here. Try a larger radius or a different resource type.</div>
          )}
          {resources.length > 0 && visible.length === 0 && (
            <div className="rounded-xl border bg-white p-5 text-gray-700">No results match “{query}”. Try a different name or clear the search box.</div>
          )}

          <div className="grid gap-3">
            {visible.map((resource) => {
              const id = String(resource.id);
              const opened = openedId === id;
              const road = roadLookups[id];
              const urls = mapsUrls(resource);
              const website = safeHttpUrl(resource.website);
              const sourceUrl = safeHttpUrl(resource.sourceUrl);
              return (
                <article key={id} className={`min-w-0 overflow-hidden rounded-2xl border bg-white shadow-sm transition ${opened ? "border-blue-300 ring-1 ring-blue-100" : "border-gray-200 hover:border-gray-300"}`}>
                  <button
                    type="button"
                    onClick={() => setOpenedId(opened ? null : id)}
                    aria-expanded={opened}
                    aria-controls={`resource-extra-${id}`}
                    className="w-full p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:p-5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-2">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${categoryStyles[resource.resourceType]}`}>{labels[resource.resourceType]}</span>
                        <h3 className="break-words text-lg font-bold leading-snug text-gray-900">{resource.name}</h3>
                        <p className="break-words text-sm text-gray-600">{[resource.address, resource.city, resource.state, resource.zipCode].filter(Boolean).join(", ") || "Address not listed"}</p>
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <span className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-800">{resource.distanceMiles.toFixed(2)} mi <span className="font-normal text-gray-500">straight-line</span></span>
                        <span className="text-sm font-semibold text-blue-700">{opened ? "Hide details −" : "Details & directions +"}</span>
                      </div>
                    </div>
                  </button>

                  {opened && (
                    <div id={`resource-extra-${id}`} className="space-y-4 border-t border-gray-200 bg-slate-50 px-4 py-4 sm:px-5">
                      {resource.resourceType === "FOOD_BANK" && resource.directService === false && (
                        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">This is a regional food-bank facility. Direct public food pickup is not confirmed; contact the organization before traveling.</p>
                      )}
                      {resource.serviceNote && <p className="text-sm text-gray-700">{resource.serviceNote}</p>}
                      {resource.hours && <p className="text-sm text-gray-700"><strong>Listed hours:</strong> {resource.hours}</p>}
                      {resource.storeType && <p className="text-sm text-gray-700"><strong>Store type:</strong> {resource.storeType}</p>}

                      <div className="rounded-xl border border-blue-100 bg-white p-4">
                        <p className="font-semibold text-gray-900">Driving route from the selected search location</p>
                        <p className="mt-1 text-xs text-gray-600">Uses mapped roads, not straight-line distance. Route and travel time are estimates without live traffic.</p>
                        {road?.status === "ready" && road.route && (
                          <p role="status" className="mt-3 text-base font-bold text-blue-900">{road.route.distanceMiles.toFixed(1)} miles by road · about {road.route.durationMinutes} min driving</p>
                        )}
                        {road?.status === "error" && <p role="status" className="mt-2 text-sm text-amber-800">{road.message}</p>}
                        <button
                          type="button"
                          onClick={() => void calculateRoute(resource)}
                          disabled={road?.status === "loading"}
                          className="mt-3 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                        >
                          {road?.status === "loading" ? "Calculating route…" : road?.status === "ready" ? "Refresh driving route" : "Calculate driving distance"}
                        </button>
                        <p className="mt-2 text-xs text-gray-500">Road estimates: OSRM with OpenStreetMap data (ODbL). The search radius and sort order still use straight-line distance.</p>
                      </div>

                      <div>
                        <p className="mb-2 text-sm font-semibold text-gray-800">Get turn-by-turn directions from your current location</p>
                        <div className="flex flex-wrap gap-2">
                          <a href={urls.google} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Open Google Maps ↗</a>
                          <a href={urls.apple} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Open Apple Maps ↗</a>
                          {resource.phone && <a href={`tel:${resource.phone.replace(/[^+\d]/g, "")}`} className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 hover:bg-gray-100">Call {resource.phone}</a>}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                        {website && <a href={website} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-800 underline underline-offset-2">Organization website ↗</a>}
                        {sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-800 underline underline-offset-2">View data source ↗</a>}
                      </div>
                      <p className="text-xs text-gray-600">
                        {resource.source ? `Source: ${resource.source}. ` : ""}
                        {resource.verificationStatus ? `Listing status: ${resource.verificationStatus.replaceAll("_", " ")}. ` : ""}
                        Confirm location, hours, availability, and eligibility before visiting.
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
