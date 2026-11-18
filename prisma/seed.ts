import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_PHONE = "13800138000";
const DEMO_EMAIL = "demo@trip.com";
const DEMO_PASSWORD = "123456";

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: { passwordHash },
    create: {
      phone: DEMO_PHONE,
      email: DEMO_EMAIL,
      passwordHash,
      avatarStyle: "ocean",
    },
  });

  await prisma.trip.deleteMany({ where: { userId: user.id } });
  await prisma.checkIn.deleteMany({ where: { userId: user.id } });
  await prisma.notification.deleteMany({ where: { userId: user.id } });

  const daysAgo = (days: number) =>
    new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const hangzhouDays = [
    {
      dayIndex: 1,
      theme: "西湖东岸经典",
      timeBlocks: [
        {
          time: "08:30",
          activity: "环湖漫步至断桥",
          placeName: "断桥残雪",
          placeCategory: "attraction",
          transportHint: "步行约 10 分钟",
          notes: "清晨人少，适合拍照",
          address: "浙江省杭州市西湖区杭州西湖风景名胜区-断桥残雪",
          lng: 120.151347,
          lat: 30.258151,
        },
        {
          time: "12:00",
          activity: "孤山路午餐：西湖醋鱼",
          placeName: "楼外楼(孤山路店)",
          placeCategory: "food",
          transportHint: "步行约 15 分钟",
          notes: "人均约 ¥150，建议提前取号",
          address: "浙江省杭州市西湖区孤山路",
          lng: 120.142841,
          lat: 30.250264,
        },
        {
          time: "14:30",
          activity: "苏堤春晓骑行",
          placeName: "苏堤",
          placeCategory: "attraction",
          transportHint: "骑行约 15 分钟",
          notes: "可租共享单车，沿途有多个观景台",
          address: "浙江省杭州市西湖区苏堤",
          lng: 120.138109,
          lat: 30.244119,
        },
        {
          time: "17:30",
          activity: "雷峰塔看夕照",
          placeName: "雷峰塔",
          placeCategory: "attraction",
          transportHint: "步行约 12 分钟",
          notes: "登塔需购票，日落前一小时最佳",
          address: "浙江省杭州市西湖区雷峰塔",
          lng: 120.148849,
          lat: 30.230934,
        },
      ],
    },
    {
      dayIndex: 2,
      theme: "灵隐茶香与九溪",
      timeBlocks: [
        {
          time: "08:30",
          activity: "灵隐寺与飞来峰造像",
          placeName: "灵隐寺",
          placeCategory: "attraction",
          transportHint: "公交约 25 分钟",
          notes: "需先购飞来峰景区门票",
          address: "浙江省杭州市西湖区灵隐寺",
          lng: 120.102352,
          lat: 30.239963,
        },
        {
          time: "12:30",
          activity: "龙井村农家菜",
          placeName: "龙井村",
          placeCategory: "food",
          transportHint: "公交约 15 分钟",
          notes: "茶香鸡与龙井虾仁值得一试",
          address: "浙江省杭州市西湖区龙井村",
          lng: 120.107111,
          lat: 30.217394,
        },
        {
          time: "15:00",
          activity: "九溪十八涧徒步",
          placeName: "九溪",
          placeCategory: "attraction",
          transportHint: "公交约 20 分钟",
          notes: "溪边石板路湿滑，穿防滑鞋",
          address: "浙江省杭州市西湖区九溪",
          lng: 120.117648,
          lat: 30.215943,
        },
        {
          time: "18:00",
          activity: "河坊街夜宵",
          placeName: "河坊街",
          placeCategory: "food",
          transportHint: "打车约 20 分钟",
          notes: "定胜糕、葱包桧适合边走边吃",
          address: "浙江省杭州市上城区河坊街",
          lng: 120.170888,
          lat: 30.240244,
        },
      ],
    },
    {
      dayIndex: 3,
      theme: "老城烟火与西溪",
      timeBlocks: [
        {
          time: "09:00",
          activity: "南宋御街历史街区",
          placeName: "南宋御街",
          placeCategory: "attraction",
          transportHint: "地铁 1 号线定安路站步行 5 分钟",
          notes: "沿街多为老字号与手作店",
          address: "浙江省杭州市上城区南宋御街",
          lng: 120.170836,
          lat: 30.240948,
        },
        {
          time: "12:00",
          activity: "湖滨商圈午餐",
          placeName: "湖滨银泰in77",
          placeCategory: "food",
          transportHint: "步行约 15 分钟",
          notes: "选择多，适合休整",
          address: "浙江省杭州市上城区湖滨",
          lng: 120.166354,
          lat: 30.252201,
        },
        {
          time: "15:00",
          activity: "西溪湿地摇橹船",
          placeName: "西溪国家湿地公园",
          placeCategory: "attraction",
          transportHint: "打车约 25 分钟",
          notes: "建议从东门进入，船票另计",
          address: "浙江省杭州市西湖区西溪国家湿地公园",
          lng: 120.088879,
          lat: 30.275004,
        },
      ],
    },
  ];

  const hangzhouTrip = await prisma.trip.create({
    data: {
      userId: user.id,
      title: "杭州 3 日西湖慢行",
      origin: "上海",
      destination: "杭州",
      destinations: JSON.stringify(["杭州"]),
      days: 3,
      budget: "comfort",
      budgetAmount: 6000,
      startDate: daysAgo(40),
      endDate: daysAgo(38),
      adults: 2,
      children: 0,
      preferences: JSON.stringify(["自然风光", "历史文化", "美食"]),
      status: "selected",
      isVisited: true,
      distance: 186.5,
      transportMode: "train",
      itineraries: {
        create: [
          {
            variantLabel: "A",
            summary:
              "西湖经典线：湖边漫步、灵隐龙井与西溪摇橹船串联，节奏松弛不赶路。适合：第一次来杭州、情侣与家庭出行。",
            days: JSON.stringify(hangzhouDays),
            isSelected: true,
            places: {
              create: hangzhouDays.flatMap((day) =>
                day.timeBlocks.map((block, index) => ({
                  dayIndex: day.dayIndex,
                  sortOrder: index,
                  name: block.placeName,
                  category: block.placeCategory,
                  address: block.address,
                  lat: block.lat,
                  lng: block.lng,
                  notes: block.notes,
                })),
              ),
            },
          },
        ],
      },
    },
  });

  await prisma.trip.create({
    data: {
      userId: user.id,
      title: "大理 4 日洱海环线",
      origin: "成都",
      destination: "大理",
      destinations: JSON.stringify(["大理"]),
      days: 4,
      budget: "economy",
      budgetAmount: 8000,
      startDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 23 * 24 * 60 * 60 * 1000),
      adults: 2,
      children: 1,
      preferences: JSON.stringify(["自然风光", "慢节奏"]),
      status: "generating",
      distance: 420,
      transportMode: "plane",
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: user.id,
        type: "trip_generated",
        title: "杭州 3 日行程方案已生成",
        content: "已生成 3 个差异化方案，去挑一个最适合你的版本吧。",
        tripId: hangzhouTrip.id,
        createdAt: new Date(Date.now() - 42 * 60 * 1000),
      },
      {
        userId: user.id,
        type: "variant_selected",
        title: "已选择「杭州 3 日西湖慢行」方案 A",
        content: "行程状态已更新，随时可以查看逐日安排、地点定位与当日路线。",
        tripId: hangzhouTrip.id,
        readAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
        createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
      },
      {
        userId: user.id,
        type: "system",
        title: "欢迎使用 Bovue",
        content: "输入目的地、天数与偏好，Bovue 会为你生成 3 个可对比的行程方案。",
        createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000),
      },
    ],
  });

  await prisma.checkIn.createMany({
    data: [
      {
        userId: user.id,
        tripId: hangzhouTrip.id,
        placeName: "断桥残雪",
        province: "浙江省",
        city: "杭州市",
        country: "中国",
        lat: 30.258151,
        lng: 120.151347,
        photos: JSON.stringify([]),
        notes: "清晨的西湖很安静，断桥上几乎没有人。",
        visitDate: daysAgo(40),
      },
      {
        userId: user.id,
        tripId: hangzhouTrip.id,
        placeName: "苏堤",
        province: "浙江省",
        city: "杭州市",
        country: "中国",
        lat: 30.244119,
        lng: 120.138109,
        photos: JSON.stringify([]),
        notes: "沿着苏堤骑了一整圈，两侧的柳树刚刚返青。",
        visitDate: daysAgo(40),
      },
      {
        userId: user.id,
        tripId: hangzhouTrip.id,
        placeName: "雷峰塔",
        province: "浙江省",
        city: "杭州市",
        country: "中国",
        lat: 30.230934,
        lng: 120.148849,
        photos: JSON.stringify([]),
        notes: "赶上了日落，塔顶能俯瞰整个西湖。",
        visitDate: daysAgo(40),
      },
      {
        userId: user.id,
        tripId: hangzhouTrip.id,
        placeName: "灵隐寺",
        province: "浙江省",
        city: "杭州市",
        country: "中国",
        lat: 30.239963,
        lng: 120.102352,
        photos: JSON.stringify([]),
        notes: "飞来峰的石刻保存得很好，香火很旺。",
        visitDate: daysAgo(39),
      },
      {
        userId: user.id,
        tripId: hangzhouTrip.id,
        placeName: "西溪国家湿地公园",
        province: "浙江省",
        city: "杭州市",
        country: "中国",
        lat: 30.275004,
        lng: 120.088879,
        photos: JSON.stringify([]),
        notes: "摇橹船慢慢穿过芦苇荡，很适合放空。",
        visitDate: daysAgo(38),
      },
      {
        userId: user.id,
        tripId: hangzhouTrip.id,
        placeName: "乌镇西栅",
        province: "浙江省",
        city: "嘉兴市",
        country: "中国",
        lat: 30.735,
        lng: 120.4896,
        photos: JSON.stringify([]),
        notes: "顺路加的半日游，傍晚的水上市集灯光很好看。",
        visitDate: daysAgo(37),
      },
    ],
  });

  console.log(`Seed 完成：演示账号 ${DEMO_PHONE} / ${DEMO_EMAIL}，密码 ${DEMO_PASSWORD}`);
  console.log(`示例行程：${hangzhouTrip.title}（${hangzhouTrip.id}）`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
