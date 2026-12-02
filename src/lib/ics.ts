import type { DayPlan } from "@/lib/ai/schema";

const DEFAULT_EVENT_MINUTES = 90;

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** ics 要求本地时间格式（无 Z），由日历客户端按本地时区解释 */
function formatLocal(date: Date) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}00`;
}

function formatUtc(date: Date) {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(
    date.getUTCDate(),
  )}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(
    date.getUTCSeconds(),
  )}Z`;
}

function escapeIcs(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function parseTime(value: string) {
  const matched = value.match(/(\d{1,2}):(\d{2})(?:\s*[-–~]\s*(\d{1,2}):(\d{2}))?/);
  if (!matched) return { hour: 9, minute: 0, endMinutes: null as number | null };
  const hour = Math.min(Number(matched[1]), 23);
  const minute = Math.min(Number(matched[2]), 59);
  const endMinutes = matched[3]
    ? Math.min(Number(matched[3]), 23) * 60 + Math.min(Number(matched[4]), 59)
    : null;
  return { hour, minute, endMinutes };
}

/** 把行程时间块转成 .ics 日历文本；没有出发日期时返回 null */
export function buildTripIcs({
  tripId,
  title,
  destination,
  startDate,
  dayPlans,
}: {
  tripId: string;
  title: string;
  destination: string;
  startDate: string | null;
  dayPlans: DayPlan[];
}) {
  if (!startDate) return null;

  const base = new Date(startDate);
  const now = new Date();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Bovue//Trip Planner//CN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcs(title)}`,
  ];

  dayPlans.forEach((day) => {
    const dayDate = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + day.dayIndex - 1,
    );

    day.timeBlocks.forEach((block, index) => {
      const { hour, minute, endMinutes } = parseTime(block.time);
      const start = new Date(dayDate);
      start.setHours(hour, minute, 0, 0);
      const end = new Date(start);
      if (endMinutes !== null) {
        const dayStart = new Date(dayDate);
        dayStart.setHours(0, 0, 0, 0);
        end.setTime(dayStart.getTime() + endMinutes * 60_000);
      } else {
        end.setMinutes(end.getMinutes() + DEFAULT_EVENT_MINUTES);
      }
      if (end <= start) end.setTime(start.getTime() + DEFAULT_EVENT_MINUTES * 60_000);

      const summary = `D${day.dayIndex} ${block.placeName || block.activity}`;
      const descriptionParts = [block.activity];
      if (block.transportHint) descriptionParts.push(`交通：${block.transportHint}`);
      if (block.notes) descriptionParts.push(block.notes);

      lines.push(
        "BEGIN:VEVENT",
        `UID:${tripId}-${day.dayIndex}-${index}@bovue`,
        `DTSTAMP:${formatUtc(now)}`,
        `DTSTART:${formatLocal(start)}`,
        `DTEND:${formatLocal(end)}`,
        `SUMMARY:${escapeIcs(summary)}`,
        `DESCRIPTION:${escapeIcs(descriptionParts.join("\n"))}`,
        `LOCATION:${escapeIcs(block.placeName || destination)}`,
        "END:VEVENT",
      );
    });
  });

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
