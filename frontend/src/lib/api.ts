
import type {
  FoodAccessResult,
  GeocodeResult,
  NearbyResource,
  ResourceType,
} from "@/types/api";

// Backend API address.
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://127.0.0.1:8000";

// ------------------------------------------
// 1. Get real USDA food-access classification
// ------------------------------------------

export async function getFoodAccess(
  latitude: number,
  longitude: number
): Promise<FoodAccessResult> {
  const params = new URLSearchParams({
    lat: latitude.toString(),
    lng: longitude.toString(),
  });

  const response = await fetch(
    `${API_BASE_URL}/api/food-access/real?${params.toString()}`
  );

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(
        "No USDA food-access data covers this location."
      );
    }

    throw new Error(
      "Unable to determine food-access status."
    );
  }

  return response.json();
}

// ------------------------------------------
// 2. Get nearby real food resources
// ------------------------------------------

type NearbyResourceOptions = {
  radius?: number;
  type?: ResourceType;
  limit?: number;
};

export async function getNearbyResources(
  latitude: number,
  longitude: number,
  options: NearbyResourceOptions = {}
): Promise<NearbyResource[]> {
  const {
    radius = 10,
    type,
    limit = 50,
  } = options;

  const params = new URLSearchParams({
    lat: latitude.toString(),
    lng: longitude.toString(),
    radius: radius.toString(),
    limit: limit.toString(),
  });

  // Add resource type BEFORE making the request.
  if (type) {
    params.set("type", type);
  }

  // Get SNAP retailers and assistance sites.
  const response = await fetch(
    `${API_BASE_URL}/api/resources/combined/nearby?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error(
      "Unable to load nearby food resources."
    );
  }

  return response.json();
}

// ------------------------------------------
// 3. Convert street address into coordinates
// ------------------------------------------

export async function geocodeAddress(
  address: string
): Promise<GeocodeResult> {
  const params = new URLSearchParams({
    address: address.trim(),
  });

  const response = await fetch(
    `${API_BASE_URL}/api/geocode?${params.toString()}`
  );

  if (response.status === 404) {
    throw new Error(
      "No matching address was found. Check the street, city, and state."
    );
  }

  if (!response.ok) {
    throw new Error(
      "Unable to look up this address right now. Please try again."
    );
  }

  return response.json();
}
