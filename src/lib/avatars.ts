export const AVATAR_STYLES = [
  {
    id: "sunset",
    label: "日落",
    emoji: "🌅",
    gradient: "bg-gradient-to-br from-orange-400 via-rose-400 to-pink-500",
  },
  {
    id: "ocean",
    label: "海洋",
    emoji: "🌊",
    gradient: "bg-gradient-to-br from-sky-400 via-cyan-400 to-blue-500",
  },
  {
    id: "forest",
    label: "森林",
    emoji: "🌿",
    gradient: "bg-gradient-to-br from-emerald-400 via-teal-400 to-green-600",
  },
  {
    id: "grape",
    label: "葡萄",
    emoji: "🍇",
    gradient: "bg-gradient-to-br from-violet-400 via-purple-400 to-indigo-500",
  },
  {
    id: "amber",
    label: "琥珀",
    emoji: "☀️",
    gradient: "bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-500",
  },
  {
    id: "mono",
    label: "石墨",
    emoji: "🌙",
    gradient: "bg-gradient-to-br from-slate-500 via-slate-600 to-zinc-800",
  },
] as const;

export type AvatarStyle = (typeof AVATAR_STYLES)[number]["id"];

export const DEFAULT_AVATAR_STYLE: AvatarStyle = "sunset";

export function getAvatarStyle(id?: string | null) {
  return AVATAR_STYLES.find((style) => style.id === id) ?? AVATAR_STYLES[0];
}

export function isAvatarStyle(value: unknown): value is AvatarStyle {
  return (
    typeof value === "string" &&
    AVATAR_STYLES.some((style) => style.id === value)
  );
}
