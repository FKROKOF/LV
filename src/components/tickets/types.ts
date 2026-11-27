import type { TicketColorKey, TicketTemplate } from "@/components/tickets/ticket-styles";

/** 票根 UI 展示模型：列表页先用 Mock，第三阶段换成 /api/tickets 的聚合结果 */
export type TicketView = {
  id: string;
  cityName: string;
  cityPinyin: string;
  region: string;
  country: string;
  /** 封面照片地址或 IndexedDB Key */
  coverPhotoUrl: string;
  /** 照片加载失败时的纯 CSS 渐变兜底 */
  coverGradient: string;
  /** YYYY-MM-DD */
  firstVisitDate: string;
  lastVisitDate: string;
  totalCheckIns: number;
  totalPhotos: number;
  distanceKm: number;
  notes: string;
  ticketNo: string;
  templateStyle: TicketTemplate;
  themeColor: TicketColorKey;
};
