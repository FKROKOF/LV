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

/** 自定义头像图片的访问前缀；avatarStyle 存成 `/api/avatar/<userId>?v=...` */
export const AVATAR_IMAGE_PATH = "/api/avatar/";

/** avatarStyle 是自定义图片地址（而不是预设风格 id） */
export function isCustomAvatar(value?: string | null): boolean {
  return typeof value === "string" && value.startsWith(AVATAR_IMAGE_PATH);
}

export type ResolvedAvatar = {
  id: string;
  label: string;
  emoji: string;
  gradient: string;
  /** 自定义头像图片地址；为 null 时用 emoji + 渐变兜底 */
  photoUrl: string | null;
};

export function getAvatarStyle(id?: string | null): ResolvedAvatar {
  // 自定义头像：emoji / 渐变作为图片加载失败时的兜底
  if (typeof id === "string" && isCustomAvatar(id)) {
    return { ...AVATAR_STYLES[0], photoUrl: id };
  }
  const style = AVATAR_STYLES.find((item) => item.id === id) ?? AVATAR_STYLES[0];
  return { ...style, photoUrl: null };
}

export function isAvatarStyle(value: unknown): value is AvatarStyle {
  return (
    typeof value === "string" &&
    AVATAR_STYLES.some((style) => style.id === value)
  );
}
