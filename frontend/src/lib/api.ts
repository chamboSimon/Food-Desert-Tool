import type {
  FoodAccessResult,
  NearbyResource,
  ResourceType,
} from "@/types/api";


// Keep the backend address in one place, with a local default for development.
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://127.0.0.1:8000";


// Ask the backend which stored food-access area covers the selected point.
export async function getFoodAccess(
  latitude: number,
  longitude: number
): Promise<FoodAccessResult> {
  const params = new URLSearchParams({
    lat: latitude.toString(),
    lng: longitude.toString(),
  });

  const response = await fetch(
    `${API_BASE_URL}/api/food-access?${params.toString()}`
  );

  if (!response.ok) {
    // Missing coverage means the dataset cannot classify this location.
    if (response.status === 404) {
      throw new Error(
        "No food-access data covers this location."
      );
    }

    throw new Error(
      "Unable to determine food-access status."
    );
  }

  return response.json();
}


type NearbyResourceOptions = {
  radius?: number;
  type?: ResourceType;
  limit?: number;
};


// Share request construction here so UI components only need coordinates and optional filters.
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

  if (type) {
    params.set("type", type);
  }

  const response = await fetch(
    `${API_BASE_URL}/api/resources/nearby?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error(
      "Unable to load nearby food resources."
    );
  }

  return response.json();
}