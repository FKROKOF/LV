export type FootprintPlace = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** 所属城市；同一城市的地点共用一根图钉（锚点），照片围绕锚点散落 */
  city?: string | null;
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
