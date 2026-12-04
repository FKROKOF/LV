export const SEASONAL_THEMES = [
  {
    id: "spring",
    label: "春日新绿",
    emoji: "🌱",
    description: "新绿与暖阳，适合轻盈的春日行程",
    swatch: ["212 72% 53%", "158 44% 94%", "162 46% 45%"],
  },
  {
    id: "summer",
    label: "盛夏海岸",
    emoji: "🌊",
    description: "海蓝与阳光，记录海岛与夏日公路",
    swatch: ["212 72% 53%", "198 62% 94%", "199 82% 55%"],
  },
  {
    id: "autumn",
    label: "秋日枫糖",
    emoji: "🍁",
    description: "琥珀与枫红，收藏秋日出行的温度",
    swatch: ["212 72% 53%", "31 62% 94%", "14 82% 64%"],
  },
  {
    id: "winter",
    label: "冬夜雪原",
    emoji: "❄️",
    description: "雪蓝与静谧，适合清冷的冬日旅途",
    swatch: ["212 72% 53%", "210 58% 95%", "215 60% 78%"],
  },
] as const;

export type SeasonalTheme = (typeof SEASONAL_THEMES)[number]["id"];

export const THEME_IDS = SEASONAL_THEMES.map((theme) => theme.id);

export const DEFAULT_THEME: SeasonalTheme = "spring";

export function isSeasonalTheme(value: unknown): value is SeasonalTheme {
  return (
    typeof value === "string" &&
    SEASONAL_THEMES.some((theme) => theme.id === value)
  );
}

export function getSeasonalTheme(id?: string | null) {
  return SEASONAL_THEMES.find((theme) => theme.id === id) ?? SEASONAL_THEMES[0];
}
