
export type FoodAccessResult = {
  isFoodDesert: boolean;
  classification: string;
  tractId: string | null;
  areaName: string;
  source?: string;
  sourceYear?: number;
  indicator?: string;
};

export type ResourceType =
  | "FOOD_PANTRY"
  | "FOOD_BANK"
  | "SNAP_RETAILER";

export type NearbyResource = {
  // Unique resource identifier
  id: string | number;

  // Basic resource information
  name: string;
  resourceType: ResourceType;
  address: string | null;
  city: string | null;
  state: string | null;
  zipCode?: string | null;

  // Geographic coordinates
  latitude: number;
  longitude: number;
  distanceMiles: number;

  // Contact information
  hours: string | null;
  phone: string | null;
  website?: string | null;

  // SNAP retailer information
  storeType?: string | null;

  // Data source information
  source?: string | null;
  sourceUrl?: string | null;
  sourceReviewedAt?: string | null;

  // Food assistance verification
  verificationStatus?: string | null;
  directService?: boolean | null;
  serviceNote?: string | null;
};

export type GeocodeResult = {
  matchedAddress: string;
  latitude: number;
  longitude: number;
};
