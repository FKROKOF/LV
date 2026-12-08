/**
 * 给哈尔滨行程写入测试打卡（图文 + 纯文字「拾光手记」），用于验证各区域数据联动。
 *
 * 运行：npx tsx scripts/seed-harbin-memories.ts
 * 幂等：同一行程下按 placeName 匹配，已存在则更新文案与照片，不会重复创建。
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type Template = {
  placeName: string;
  dayIndex: number;
  lat: number;
  lng: number;
  notes: string;
  photos: string[];
};

const TEMPLATES: Template[] = [
  {
    placeName: "索菲亚大教堂",
    dayIndex: 1,
    lat: 45.770125,
    lng: 126.627215,
    photos: ["/memories/harbin-sofia.jpg"],
    notes:
      "雪夜的圣索菲亚最像童话。绿顶被灯光打得发亮，广场上的雪被踩得吱吱响。站着看了很久，呼出的白气比闪光灯还亮。",
  },
  {
    placeName: "中央大街",
    dayIndex: 1,
    lat: 45.774014,
    lng: 126.618916,
    photos: [
      "/memories/harbin-central-street.jpg",
      "/memories/harbin-sofia.jpg",
    ],
    notes:
      "面包石被雪磨得发亮，两边的老建筑像从欧洲旧照片里搬出来的。买了一杯热格瓦斯暖手，走完整条街脚趾还是冻麻了。",
  },
  {
    placeName: "老厨家",
    dayIndex: 1,
    lat: 45.732017,
    lng: 126.643656,
    photos: ["/memories/harbin-guobaorou.jpg"],
    notes:
      "第一口锅包肉，酸甜壳一咬就碎，里面的肉还冒着热气。东北菜的分量是真的不客气，三个人点四个菜撑到走不动。",
  },
  {
    placeName: "太阳岛风景区",
    dayIndex: 2,
    lat: 45.7987,
    lng: 126.5966,
    photos: ["/memories/harbin-sun-island.jpg"],
    notes:
      "零下二十几度的晴天，雪雕在阳光下发白得晃眼。松树上挂满雪，安静得只剩踩雪的声音。",
  },
  {
    placeName: "哈尔滨冰雪大世界",
    dayIndex: 2,
    lat: 45.7919,
    lng: 126.5856,
    photos: ["/memories/harbin-ice-world.jpg"],
    notes:
      "天黑后的冰城堡全部亮起来，蓝紫交替，像走进游戏场景。滑梯排队排了四十分钟，滑下来只有十几秒，但值。",
  },
  {
    placeName: "哈药六厂",
    dayIndex: 1,
    lat: 45.900841,
    lng: 126.581821,
    photos: [],
    notes:
      "路过打卡的工业风建筑，红砖配雪意外地好拍。没多停留，但记住了这座城市除了欧式还有另一面。",
  },
  {
    placeName: "哈尔滨极地馆",
    dayIndex: 3,
    lat: 45.7996,
    lng: 126.5989,
    photos: [],
    notes:
      "白鲸表演比想象中治愈，两只白鲸贴着玻璃转圈。室内暖气很足，是冻了一上午之后最幸福的地方。",
  },
  {
    placeName: "秋林国际购物中心",
    dayIndex: 3,
    lat: 45.7623,
    lng: 126.6358,
    photos: [],
    notes:
      "临走前补货红肠和大列巴，柜台前排着队。拎着两袋特产出门，才真切觉得这趟要结束了。",
  },
];

/** 以本地中午为准，避免时区把日期推到前一天 */
function visitDateFor(startDate: Date, dayIndex: number) {
  const date = new Date(startDate);
  date.setDate(date.getDate() + (dayIndex - 1));
  date.setHours(12, 0, 0, 0);
  return date;
}

async function main() {
  const trip = await prisma.trip.findFirst({
    where: { destination: { contains: "哈尔滨" } },
    select: {
      id: true,
      userId: true,
      startDate: true,
      title: true,
    },
  });

  if (!trip) {
    console.error("未找到哈尔滨行程");
    return;
  }

  const startDate = trip.startDate ?? new Date();
  let created = 0;
  let updated = 0;

  for (const item of TEMPLATES) {
    const payload = {
      userId: trip.userId,
      tripId: trip.id,
      placeName: item.placeName,
      province: "黑龙江省",
      city: "哈尔滨市",
      country: "中国",
      lat: item.lat,
      lng: item.lng,
      photos: JSON.stringify(item.photos),
      notes: item.notes,
      visitDate: visitDateFor(startDate, item.dayIndex),
    };

    const existing = await prisma.checkIn.findFirst({
      where: { tripId: trip.id, placeName: item.placeName },
      select: { id: true },
    });

    if (existing) {
      await prisma.checkIn.update({ where: { id: existing.id }, data: payload });
      updated += 1;
    } else {
      await prisma.checkIn.create({ data: payload });
      created += 1;
    }
  }

  const total = await prisma.checkIn.count({ where: { tripId: trip.id } });
  console.log(
    `行程「${trip.title}」写入完成：新增 ${created} 条，更新 ${updated} 条，当前共 ${total} 条打卡。`,
  );
}

main().finally(() => prisma.$disconnect());
