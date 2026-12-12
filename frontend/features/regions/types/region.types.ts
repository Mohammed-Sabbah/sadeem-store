export interface RegionCity {
  id: string;
  name: string;
  center: {
    lat: number;
    lng: number;
  };
}

export interface RegionItem {
  id: string;
  name: string;
  isActive: boolean;
  center: {
    lat: number;
    lng: number;
  };
  cities: RegionCity[];
}

export interface RegionsResponse {
  count?: number;
  regions?: Record<string, RegionItem>;
  list?: RegionItem[];
}
