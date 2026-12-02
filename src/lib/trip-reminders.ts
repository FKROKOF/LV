export type TripReminder = {
  title: string;
  detail: string;
};

/** 由行程真实状态推导出发前需要核对的事项 */
export function buildTripReminders({
  hotelName,
  checklistDone,
  checklistTotal,
  startDate,
  endDate,
  status,
}: {
  hotelName: string | null;
  checklistDone: number;
  checklistTotal: number;
  startDate: string | null;
  endDate: string | null;
  status: string;
}): TripReminder[] {
  const reminders: TripReminder[] = [];

  if (!hotelName) {
    reminders.push({
      title: "住宿还未确认",
      detail: "补充酒店或住宿区域后，每天的起终点会更清晰",
    });
  }
  if (checklistTotal > checklistDone) {
    reminders.push({
      title: "行前清单未完成",
      detail: `还有 ${checklistTotal - checklistDone} 项准备事项待勾选`,
    });
  }
  if (!startDate) return reminders;

  const today = new Date();
  const start = new Date(startDate);
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  const startOfStart = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate(),
  ).getTime();
  const diffDays = Math.ceil((startOfStart - startOfToday) / 86_400_000);
  const ended =
    endDate !== null &&
    new Date(
      new Date(endDate).getFullYear(),
      new Date(endDate).getMonth(),
      new Date(endDate).getDate(),
    ).getTime() < startOfToday;

  if (diffDays > 0) {
    reminders.push({
      title: "出发倒计时",
      detail: `距出发还有 ${diffDays} 天，记得提前值机或取票`,
    });
  } else if (diffDays === 0) {
    reminders.push({
      title: "今天出发",
      detail: "祝旅途顺利，记得在拾光里留下第一张打卡",
    });
  } else if (!ended) {
    reminders.push({
      title: "旅程进行中",
      detail: "及时补上打卡照片，结束后可在拾光回顾",
    });
  } else if (status !== "completed") {
    reminders.push({
      title: "行程已结束",
      detail: "可以在拾光里补齐照片与回忆，并标记行程完成",
    });
  }

  return reminders;
}
