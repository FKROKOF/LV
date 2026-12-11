export function maskAccount(account?: string | null) {
  if (!account) return "旅行者";
  if (/^\d{11}$/.test(account)) {
    return `${account.slice(0, 3)}****${account.slice(-4)}`;
  }
  const [name, domain] = account.split("@");
  if (!domain) return account;
  const visible = name.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function formatDate(value: Date | string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

/**
 * 取「北京时间的日期键」（YYYY-MM-DD）。
 *
 * 行程日期在库里可能有两种存法：本地零点（+08 的 00:00）或 UTC 零点，
 * 直接用 toISOString().slice(0,10) 会相差一天。这里统一按东八区取日期。
 */
export function toDateKey(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Shanghai",
  }).formatToParts(date);
  const pick = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

export function formatRelativeTime(value: Date | string) {
  const date = new Date(value);
  const diff = Date.now() - date.getTime();
  const minute = 60_000;
  if (diff < minute) return "刚刚";
  if (diff < 60 * minute) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < 24 * 60 * minute) return `${Math.floor(diff / (60 * minute))} 小时前`;
  if (diff < 7 * 24 * 60 * minute) {
    return `${Math.floor(diff / (24 * 60 * minute))} 天前`;
  }
  return formatDate(date);
}

export function formatDistance(meters: number) {  if (!Number.isFinite(meters) || meters <= 0) return "--";
  return meters >= 1000
    ? `${(meters / 1000).toFixed(1)} km`
    : `${Math.round(meters)} m`;
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "--";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} 分钟`;
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟`;
}
