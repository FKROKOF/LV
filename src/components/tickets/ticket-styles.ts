/**
 * 城市票根的模板与配色定义。
 * 列表页、编辑页共用，后续接数据库时 templateStyle / themeColor 直接取这里的 id。
 */

export type TicketTemplate = "classic" | "cloud" | "vintage";

export type TicketColorKey =
  | "default"
  | "desert"
  | "lake"
  | "forest"
  | "maple"
  | "dusk"
  | "gold"
  | "slate";

export type TicketPalette = {
  id: TicketColorKey;
  label: string;
  bg: string;
  ink: string;
  accent: string;
};

export const TICKET_COLORS: TicketPalette[] = [
  { id: "default", label: "墨夜黑", bg: "#15171d", ink: "#f6f2e9", accent: "#f0c36d" },
  { id: "desert", label: "沙漠棕", bg: "#4a3324", ink: "#fbf0e3", accent: "#e6b57c" },
  { id: "lake", label: "湖水蓝", bg: "#123b49", ink: "#eaf8fb", accent: "#7cd6dc" },
  { id: "forest", label: "森林绿", bg: "#16382b", ink: "#ebf7ef", accent: "#93d6ab" },
  { id: "maple", label: "枫叶红", bg: "#48202a", ink: "#fceeed", accent: "#f2a292" },
  { id: "dusk", label: "暮光紫", bg: "#2b2346", ink: "#f2edff", accent: "#bda9ff" },
  { id: "gold", label: "沙滩金", bg: "#56431f", ink: "#fff8e9", accent: "#f4d283" },
  { id: "slate", label: "雾霾灰", bg: "#2a2f35", ink: "#f1f4f7", accent: "#aabac6" },
];

export type TicketTemplateMeta = {
  id: TicketTemplate;
  label: string;
  description: string;
  /** 卡片圆角 */
  radius: string;
  /** 编辑页模板缩略图的样式 */
  previewClass: string;
};

export const TICKET_TEMPLATES: TicketTemplateMeta[] = [
  {
    id: "classic",
    label: "经典收藏",
    description: "干净留白，像一张被妥善保存的纸质票根",
    radius: "rounded-[26px]",
    previewClass: "rounded-lg bg-[#1b1e25] ring-1 ring-white/10",
  },
  {
    id: "cloud",
    label: "云端登程",
    description: "通透玻璃与柔和光晕，适合海岛与长途飞行",
    radius: "rounded-[30px]",
    previewClass:
      "rounded-xl bg-gradient-to-br from-[#20364c] via-[#2a4460] to-[#4d6479] ring-1 ring-white/30",
  },
  {
    id: "vintage",
    label: "复古旅券",
    description: "旧纸张纹理与衬线排版，收藏慢一点的旅行",
    radius: "rounded-[14px]",
    previewClass:
      "rounded-[4px] border border-dashed border-[#e6d3ae]/40 bg-[#3c3023]",
  },
];

export function getTicketPalette(id?: string | null): TicketPalette {
  return TICKET_COLORS.find((item) => item.id === id) ?? TICKET_COLORS[0];
}

export function getTicketTemplate(id?: string | null): TicketTemplateMeta {
  return TICKET_TEMPLATES.find((item) => item.id === id) ?? TICKET_TEMPLATES[0];
}

/** "2020-11-24" → "2020.11.24" */
export function formatTicketDate(value?: string | null) {
  if (!value) return "--";
  const date = value.slice(0, 10);
  return date.replaceAll("-", ".");
}

/** 同一天只显示一个日期；跨年时保留完整年份 */
export function formatTicketRange(start?: string | null, end?: string | null) {
  if (!start) return "--";
  if (!end || start.slice(0, 10) === end.slice(0, 10)) {
    return formatTicketDate(start);
  }
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return sameYear
    ? `${formatTicketDate(start)} - ${formatTicketDate(end).slice(5)}`
    : `${formatTicketDate(start)} - ${formatTicketDate(end)}`;
}

/** 纯 CSS 模拟条形码：粗细不一的竖线循环 */
export function ticketBarcodeGradient(ink: string) {
  return `repeating-linear-gradient(90deg, ${ink} 0 2px, transparent 2px 4px, ${ink} 4px 7px, transparent 7px 10px, ${ink} 10px 11px, transparent 11px 14px, ${ink} 14px 18px, transparent 18px 20px, ${ink} 20px 21px, transparent 21px 26px)`;
}
