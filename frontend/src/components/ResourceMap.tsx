"use client";

import { useEffect, useRef } from "react";

import type { NearbyResource } from "@/types/api";


type ResourceMapProps = {
  latitude: number;
  longitude: number;
  resources: NearbyResource[];
};


export default function ResourceMap({
  latitude,
  longitude,
  resources,
}: ResourceMapProps) {
  // MapLibre needs the actual DOM element where it will draw the map.
  const mapContainerRef =
    useRef<HTMLDivElement | null>(null);


  useEffect(() => {
    if (!mapContainerRef.current) {
      return;
    }


    // The import can finish after this effect is cleaned up; this flag prevents creating a stale map.
    let cancelled = false;

    let mapInstance:
      | import("maplibre-gl").Map
      | null = null;


    async function createMap() {
      // Load the browser-based map library inside the effect, once the component has mounted.
      const maplibre = await import(
        "maplibre-gl"
      );


      if (
        cancelled ||
        !mapContainerRef.current
      ) {
        return;
      }


      // Use the worker files served from public/maplibre, copied by the predev/prebuild script.
      maplibre.setWorkerUrl(
        "/maplibre/maplibre-gl-worker.mjs"
      );


      const map = new maplibre.Map({
        container: mapContainerRef.current,

        style:
          "https://tiles.openfreemap.org/styles/bright",

        // MapLibre expects longitude first, then latitude.
        center: [
          longitude,
          latitude,
        ],

        zoom: 12,
      });


      mapInstance = map;


      map.addControl(
        new maplibre.NavigationControl(),
        "top-right"
      );


      // Build popup content as DOM nodes so labels are treated as text.

      const userPopupContent =
        document.createElement("div");

      const userTitle =
        document.createElement("strong");

      userTitle.textContent =
        "Your selected location";

      userPopupContent.appendChild(
        userTitle
      );


      // Give the selected location a distinct blue marker so it stands out from food resources.

      const userMarkerElement =
        document.createElement("div");

      userMarkerElement.style.width =
        "22px";

      userMarkerElement.style.height =
        "22px";

      userMarkerElement.style.borderRadius =
        "50%";

      userMarkerElement.style.backgroundColor =
        "#2563eb";

      userMarkerElement.style.border =
        "4px solid white";

      userMarkerElement.style.boxShadow =
        "0 1px 6px rgba(0, 0, 0, 0.35)";


      new maplibre.Marker({
        element: userMarkerElement,
      })
        .setLngLat([
          longitude,
          latitude,
        ])
        .setPopup(
          new maplibre.Popup({
            offset: 18,
          }).setDOMContent(
            userPopupContent
          )
        )
        .addTo(map);


      // Start the visible bounds at the selected location, then expand them for each resource.

      const bounds =
        new maplibre.LngLatBounds(
          [longitude, latitude],
          [longitude, latitude]
        );


      // Each resource gets a category-colored marker and a popup with the available details.

      for (const resource of resources) {
        const popup =
          document.createElement("div");


        const title =
          document.createElement("strong");

        // textContent keeps resource names from being interpreted as HTML.
        title.textContent =
          resource.name;

        popup.appendChild(title);


        const type =
          document.createElement("div");

        type.textContent =
          formatResourceType(
            resource.resourceType
          );

        popup.appendChild(type);


        const distance =
          document.createElement("div");

        distance.textContent =
          `${resource.distanceMiles.toFixed(
            2
          )} miles away`;

        // DEMO_DIRECTIONS_LINKS
        distance.textContent = `${resource.distanceMiles.toFixed(2)} miles straight-line`;
        popup.appendChild(distance);

        const directions = document.createElement("div");
        directions.style.display = "flex";
        directions.style.flexWrap = "wrap";
        directions.style.gap = "10px";
        directions.style.marginTop = "8px";
        const googleDirections = document.createElement("a");
        googleDirections.textContent = "Google Maps ↗";
        const googleParams = new URLSearchParams({
          api: "1",
          destination: `${resource.latitude},${resource.longitude}`,
          travelmode: "driving",
        });
        googleDirections.href = `https://www.google.com/maps/dir/?${googleParams.toString()}`;
        googleDirections.target = "_blank";
        googleDirections.rel = "noopener noreferrer";
        googleDirections.style.color = "#1d4ed8";
        googleDirections.style.textDecoration = "underline";
        const appleDirections = document.createElement("a");
        appleDirections.textContent = "Apple Maps ↗";
        const appleParams = new URLSearchParams({ daddr: `${resource.latitude},${resource.longitude}`, dirflg: "d" });
        appleDirections.href = `https://maps.apple.com/?${appleParams.toString()}`;
        appleDirections.target = "_blank";
        appleDirections.rel = "noopener noreferrer";
        appleDirections.style.color = "#1d4ed8";
        appleDirections.style.textDecoration = "underline";
        directions.append(googleDirections, appleDirections);
        popup.appendChild(directions);


        if (resource.address) {
          const address =
            document.createElement("div");

          address.textContent =
            resource.address;

          popup.appendChild(address);
        }


        if (
          resource.city ||
          resource.state
        ) {
          const cityState =
            document.createElement("div");

          cityState.textContent =
            [
              resource.city,
              resource.state,
            ]
              .filter(Boolean)
              .join(", ");

          popup.appendChild(cityState);
        }


        if (resource.hours) {
          const hours =
            document.createElement("div");

          hours.textContent =
            `Hours: ${resource.hours}`;

          popup.appendChild(hours);
        }


        new maplibre.Marker({
          color: getMarkerColor(
            resource.resourceType
          ),
        })
          .setLngLat([
            resource.longitude,
            resource.latitude,
          ])
          .setPopup(
            new maplibre.Popup({
              offset: 25,
            }).setDOMContent(popup)
          )
          .addTo(map);


        bounds.extend([
          resource.longitude,
          resource.latitude,
        ]);
      }


      // Include every marker with room around the edges; keep the default view when no resources exist.

      if (resources.length > 0) {
        map.fitBounds(bounds, {
          padding: 70,
          maxZoom: 13,
        });
      }
    }


    createMap();


    // Remove the old map and its listeners when inputs change or the component unmounts.
    return () => {
      cancelled = true;

      if (mapInstance) {
        mapInstance.remove();
      }
    };

  }, [
    latitude,
    longitude,
    resources,
  ]);


  return (
    <div className="relative">

      <div
        ref={mapContainerRef}
        className="h-125 w-full"
      />


      {/* Map legend */}

      <div className="absolute left-4 top-4 z-10 rounded-lg bg-white/95 p-3 shadow-md">

        <p className="mb-2 text-sm font-semibold text-gray-900">
          Map Key
        </p>


        <div className="space-y-2 text-sm text-gray-700">

          <div className="flex items-center gap-2">

            <span
              className="h-4 w-4 rounded-full border-2 border-white shadow-sm"
              style={{
                backgroundColor: "#2563eb",
              }}
            />

            Selected Location

          </div>


          <div className="flex items-center gap-2">

            <span
              className="h-3 w-3 rounded-full"
              style={{
                backgroundColor: "#16a34a",
              }}
            />

            Food Pantry

          </div>


          <div className="flex items-center gap-2">

            <span
              className="h-3 w-3 rounded-full"
              style={{
                backgroundColor: "#9333ea",
              }}
            />

            Food Bank

          </div>


          <div className="flex items-center gap-2">

            <span
              className="h-3 w-3 rounded-full"
              style={{
                backgroundColor: "#ea580c",
              }}
            />

            SNAP Retailer

          </div>

        </div>

      </div>

    </div>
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


// Keep category colors aligned with the map legend so the markers are easy to interpret.
function getMarkerColor(
  type: NearbyResource["resourceType"]
) {
  switch (type) {
    case "FOOD_PANTRY":
      return "#16a34a";

    case "FOOD_BANK":
      return "#9333ea";

    case "SNAP_RETAILER":
      return "#ea580c";
  }
}