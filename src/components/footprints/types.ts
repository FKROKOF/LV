export type FootprintPlace = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tripId: string;
  tripTitle: string;
  transportMode: string;
  dateLabel: string;
  notes: string[];
  photoKeys: string[];
  photoCount: number;
};

export type FootprintRoute = {
  tripId: string;
  transportMode: string;
  path: [number, number][];
};

export const TRANSPORT_META: Record<string, { emoji: string; label: string }> = {
  plane: { emoji: "✈️", label: "飞机" },
  train: { emoji: "🚄", label: "高铁 / 火车" },
  car: { emoji: "🚗", label: "自驾" },
};
