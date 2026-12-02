export const TRIP_DAY_MIN = 1;
export const TRIP_DAY_MAX = 10;

export const MIN_TIME_BLOCKS_PER_DAY = 3;
export const MAX_TIME_BLOCKS_PER_DAY = 10;
export const DEFAULT_TIME_BLOCK_SUGGESTION = { min: 4, max: 6 } as const;

export const PLACE_CATEGORIES = [
  "attraction",
  "food",
  "transport",
  "hotel",
] as const;
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];

export const PACE_SUGGESTIONS = {
  relaxed: {
    timeBlocks: { min: 3, max: 5 },
    coreSpots: { min: 1, max: 2 },
  },
  moderate: {
    timeBlocks: { min: 5, max: 7 },
    coreSpots: { min: 2, max: 3 },
  },
  packed: {
    timeBlocks: { min: 7, max: 9 },
    coreSpots: { min: 3, max: 4 },
  },
} as const;
