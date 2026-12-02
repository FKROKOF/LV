import {
  Baby,
  Camera,
  Coffee,
  Landmark,
  Mountain,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

export type PreferenceOption = {
  id: string;
  label: string;
  hint: string;
  icon: LucideIcon;
};

export const PREFERENCE_OPTIONS: PreferenceOption[] = [
  { id: "nature", label: "自然风光", hint: "山川湖泊与户外", icon: Mountain },
  { id: "culture", label: "历史人文", hint: "古迹、博物馆与在地文化", icon: Landmark },
  { id: "food", label: "美食探店", hint: "本地小吃与特色餐厅", icon: UtensilsCrossed },
  { id: "family", label: "亲子游", hint: "适合带孩子轻松出行", icon: Baby },
  { id: "photo", label: "拍照打卡", hint: "出片机位与城市地标", icon: Camera },
  { id: "relax", label: "休闲度假", hint: "慢节奏、留白与放松", icon: Coffee },
];

export const PREFERENCE_STORAGE_KEY = "bovue:preferences";

export function isPreferenceId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    PREFERENCE_OPTIONS.some((option) => option.id === value)
  );
}

export function parsePreferences(raw: string | null | undefined): string[] {
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter(isPreferenceId)));
  } catch {
    return [];
  }
}
