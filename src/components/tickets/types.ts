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

/** 护照本证件栏：取自账号与行程创建时填写的信息 */
export type PassportProfile = {
  name: string;
  passportNo: string;
  /** YYYY/MM/DD */
  issueDate: string;
  validUntil: string;
  hometown: string;
  totalTrips: number;
  avatarStyle: string;
};

/** 护照印章数据：城市 + 首次抵达日期 + 可下钻目标 */
export type PassportCity = {
  city: string;
  /** YYYY-MM-DD */
  date: string;
  ticketId?: string;
  tripId?: string;
};
