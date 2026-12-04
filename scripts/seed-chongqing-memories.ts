import { PrismaClient } from "@prisma/client";

/**
 * 给重庆三日游随机补充演示打卡（照片 + 心得）。
 * 只写入用户主动打卡才会产生的 CheckIn 记录，不改动行程与攻略备注。
 *
 *   npx tsx scripts/seed-chongqing-memories.ts
 *   npx tsx scripts/seed-chongqing-memories.ts <tripId>
 */

const prisma = new PrismaClient();
const tripId = process.argv[2] ?? "cmwu1inqx0001v6sgibxshciu";

type MemoryTemplate = {
  place: string;
  notes: string[];
  /** 本地演示照片，放在 public/memories 下，避免外链被浏览器拦截 */
  photos?: string[];
};

const TEMPLATES: MemoryTemplate[] = [
  {
    place: "解放碑",
    notes: [
      "晚上又绕回解放碑，霓虹一亮整条街都热闹起来，买了杯奶茶慢慢走。",
      "白天的解放碑比想象中安静，抬头看高楼把天空切成一条缝。",
    ],
    photos: ["/memories/jiefangbei.jpg"],
  },
  {
    place: "洪崖洞民俗风貌区",
    notes: [
      "从千厮门大桥看过去，整片吊脚楼层层叠叠，像掉进了动画里。",
      "灯亮起来的那一刻，江边全是举着相机的人，风里都是火锅味。",
    ],
    photos: ["/memories/hongyadong.jpg", "/memories/hongyadong-detail.jpg"],
  },
  {
    place: "南山一棵树观景台",
    notes: [
      "在山顶等到天黑，渝中半岛的灯一点点亮起来，很震撼。",
      "观景台风很大，裹紧外套看完整场夜景才下山。",
    ],
    photos: ["/memories/nanshan-night.jpg"],
  },
  {
    place: "花市豌杂面",
    notes: [
      "早餐来一碗豌杂面，麻酱很香，本地人都是站着吃完就走。",
      "面端上来还冒着热气，拌开的那一刻香味直往鼻子里钻。",
    ],
    photos: ["/memories/wanzam-noodles.jpg"],
  },
  {
    place: "十八梯传统风貌区",
    notes: [
      "从较场口一路走下来，老重庆的味道都藏在这些台阶里。",
      "新修的街区里还留着老房子，傍晚拍照的人特别多。",
    ],
  },
  {
    place: "珮姐老火锅",
    notes: [
      "九宫格红汤，辣得直冒汗，还是一口接一口停不下来。",
      "排号排到晚上九点，毛肚七上八下刚刚好。",
    ],
  },
  {
    place: "磁器口古镇",
    notes: [
      "早上去人还不多，买了陈麻花，沿着石板路一直走到江边。",
      "巷子里全是小吃摊，辣子鸡的香味一路跟着我们。",
    ],
  },
  {
    place: "长江索道",
    notes: [
      "排了四十分钟队，过江只要几分钟，江风一吹还是值得。",
      "缆车晃过江面的时候，整个渝中半岛都在脚下慢慢移动。",
    ],
  },
];

function pick<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function visitDateFor(startDate: Date | null, dayIndex: number) {
  const date = startDate ? new Date(startDate) : new Date();
  if (startDate) {
    date.setUTCDate(date.getUTCDate() + Math.max(0, dayIndex - 1));
  }
  return date;
}

async function main() {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    select: {
      id: true,
      userId: true,
      destination: true,
      startDate: true,
      itineraries: {
        orderBy: { variantLabel: "asc" },
        select: {
          isSelected: true,
          places: {
            select: { name: true, dayIndex: true, lat: true, lng: true },
          },
        },
      },
    },
  });
  if (!trip) throw new Error(`行程不存在：${tripId}`);

  const itinerary =
    trip.itineraries.find((item) => item.isSelected) ?? trip.itineraries[0];
  if (!itinerary) throw new Error("该行程没有可用的方案");

  const placeMap = new Map(
    itinerary.places
      .filter(
        (place) =>
          typeof place.lat === "number" && typeof place.lng === "number",
      )
      .map((place) => [place.name.trim(), place]),
  );

  const eligible = TEMPLATES.filter((item) => placeMap.has(item.place));
  const chosen = eligible;

  const existing = await prisma.checkIn.findMany({
    where: { tripId: trip.id },
    select: { id: true, placeName: true },
  });
  const existingMap = new Map(
    existing.map((item) => [item.placeName.trim(), item.id]),
  );

  let created = 0;
  let updated = 0;
  for (const template of chosen) {
    const place = placeMap.get(template.place);
    if (!place) continue;

    // 没有本地演示照片的地点保留为纯文字「拾光手记」
    const photos = shuffle(template.photos ?? []);

    const data = {
      province: "重庆市",
      city: "重庆市",
      country: "中国",
      lat: place.lat as number,
      lng: place.lng as number,
      photos: JSON.stringify(photos),
      notes: pick(template.notes),
      visitDate: visitDateFor(trip.startDate, place.dayIndex),
    };

    const existingId = existingMap.get(template.place);
    if (existingId) {
      await prisma.checkIn.update({ where: { id: existingId }, data });
      updated += 1;
      console.log(`~ 更新 ${template.place} · ${photos.length} 张照片`);
    } else {
      await prisma.checkIn.create({
        data: { ...data, userId: trip.userId, tripId: trip.id, placeName: template.place },
      });
      created += 1;
      console.log(
        `+ ${template.place} · ${photos.length} 张照片${photos.length === 0 ? "（纯文字）" : ""}`,
      );
    }
  }

  console.log(
    `完成：新增 ${created} 条、更新 ${updated} 条打卡（行程 ${trip.destination}）`,
  );
}

main().finally(() => prisma.$disconnect());
