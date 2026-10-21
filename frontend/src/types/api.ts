export type FoodAccessResult = {
  isFoodDesert: boolean;
  classification: string;
  tractId: string | null;
  areaName: string;
};

export type ResourceType =
  | "FOOD_PANTRY"
  | "FOOD_BANK"
  | "SNAP_RETAILER";

export type NearbyResource = {
  id: number;
  name: string;
  resourceType: ResourceType;
  address: string | null;
  city: string | null;
  state: string | null;
  latitude: number;
  longitude: number;
  distanceMiles: number;
  hours: string | null;
  phone: string | null;
  website: string | null;
};