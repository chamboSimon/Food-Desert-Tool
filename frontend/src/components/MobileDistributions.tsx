"use client";

import { useEffect, useState } from "react";

type MobileDistribution = {
  id: string;
  title: string;
  provider: string;
  address: string;
  city: string;
  state: string;
  zipCode: string | null;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  distanceMiles: number;
  sourceUrl: string | null;
  eligibilityNotes: string | null;
  accessNotes: string | null;
  verificationStatus: string;
  verifiedAt: string | null;
};

type Props = {
  latitude: number;
  longitude: number;
  radius: number;
};

// Keep this consistent with the API host configured in frontend/src/lib/api.ts.
// NEXT_PUBLIC_ variables are public browser configuration, not secret credentials.
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000";

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

function formatTime(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

export default function MobileDistributions({
  latitude,
  longitude,
  radius,
}: Props) {
  const [events, setEvents] = useState<MobileDistribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadEvents() {
      setLoading(true);
      setError(null);
      setEvents([]);

      try {
        const params = new URLSearchParams({
          lat: String(latitude),
          lng: String(longitude),
          radius: String(radius),
          days: "30",
          limit: "50",
        });
        const response = await fetch(
          `${API_BASE_URL}/api/mobile-distributions/nearby?${params.toString()}`,
          { signal: controller.signal, cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error(`Mobile distribution service returned ${response.status}.`);
        }

        const result: MobileDistribution[] = await response.json();
        if (active) setEvents(result);
      } catch (err) {
        if (active && !controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load upcoming food distributions."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadEvents();
    return () => {
      active = false;
      controller.abort();
    };
  }, [latitude, longitude, radius]);

  return (
    <section className="mt-8 rounded-2xl bg-white p-4 shadow-sm sm:p-6" aria-labelledby="mobile-distributions-heading">
      <h2 id="mobile-distributions-heading" className="text-2xl font-semibold text-gray-900">
        Upcoming Mobile Food Distributions
      </h2>
      <p className="mt-2 text-sm text-gray-600">
        Confirmed, recently reviewed distribution schedules within {radius} miles
        (straight-line distance). Events are removed after their end time.
      </p>

      {loading && (
        <p className="mt-5 text-gray-600" role="status">
          Checking upcoming distribution schedules...
        </p>
      )}
      {!loading && error && (
        <p className="mt-5 rounded-lg bg-red-50 p-4 text-red-800" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && events.length === 0 && (
        <p className="mt-5 rounded-lg bg-gray-50 p-4 text-gray-700">
          No upcoming verified mobile distributions found within {radius} miles.
          Try a different address or increase the search radius.
        </p>
      )}

      {!loading && !error && events.length > 0 && (
        <div className="mt-5 grid gap-4">
          {events.map((event) => (
            <article key={event.id} className="min-w-0 rounded-xl border border-gray-200 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="min-w-0 break-words text-lg font-semibold text-gray-900">
                 {event.title}
                 </h3>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
                  {event.distanceMiles.toFixed(2)} mi
                </span>
              </div>
              <p className="mt-2 font-medium text-gray-800">
                {formatDate(event.startsAt)}
              </p>
              <p className="mt-1 text-gray-700">
                {formatTime(event.startsAt)} – {formatTime(event.endsAt)}
              </p>
              <p className="mt-2 text-gray-700">
                {event.accessNotes ? `${event.accessNotes} · ` : ""}
                {[event.address, event.city, event.state, event.zipCode]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              <p className="mt-2 text-sm text-gray-600">Provider: {event.provider}</p>
              {event.eligibilityNotes && (
                <p className="mt-2 text-sm text-gray-700">
                  <strong>Eligibility:</strong> {event.eligibilityNotes}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                {event.sourceUrl && (
                  <a
                    href={event.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-blue-700 underline"
                  >
                    Check organizer schedule
                  </a>
                )}
                {event.verifiedAt && (
                  <span className="text-gray-500">
                    Schedule reviewed {formatDate(event.verifiedAt)}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <p className="mt-4 text-xs text-gray-500">
        Schedules and food availability may change. Check the organizer before
        traveling; residency, income, and other eligibility requirements may apply.
      </p>
    </section>
  );
}
