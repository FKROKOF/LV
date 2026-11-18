import { prisma } from "@/lib/prisma";

export type NotificationType = "trip_generated" | "variant_selected" | "system";

export const NOTIFICATION_TYPE_META: Record<
  NotificationType,
  { label: string }
> = {
  trip_generated: { label: "方案已生成" },
  variant_selected: { label: "方案已选择" },
  system: { label: "系统公告" },
};

/** 写入一条通知；失败不影响主流程 */
export async function createNotification(input: {
  userId: string;
  type: NotificationType;
  title: string;
  content: string;
  tripId?: string;
}) {
  try {
    await prisma.notification.create({ data: input });
  } catch (error) {
    console.error("[notifications]", error);
  }
}
