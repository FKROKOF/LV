import type { GenerateInput } from "@/lib/ai/prompt";
import type { DayPlan, TimeBlock, TripVariant } from "@/lib/ai/schema";
import type { BudgetValue } from "@/lib/constants";

type MockVariantConfig = {
  name: string;
  summary: (destination: string) => string;
  themes: string[];
  spots: (destination: string) => string[];
  breakfast: (destination: string) => string;
  lunch: (destination: string) => string;
  dinner: (destination: string) => string;
  dinnerBlock: (destination: string) => { time: string; activity: string; notes: string };
};

const TRANSPORT_HINT: Record<BudgetValue, string> = {
  economy: "地铁/公交约 25 分钟，可刷交通卡",
  comfort: "打车约 15 分钟，费用约 ¥30-50",
  luxury: "专车接送约 15 分钟，提前 1 小时预约",
};

const MOCK_VARIANTS: MockVariantConfig[] = [
  {
    name: "经典必游",
    summary: (destination) =>
      `经典必游：覆盖${destination}最核心的地标与顺畅动线，换乘少、不走回头路。适合：初次到访、希望一次看齐核心景点的旅行者。`,
    themes: ["城市地标与历史轴线", "老城街区与市集", "标志性景观与观景点"],
    spots: (destination) => [
      `${destination}历史博物馆`,
      `${destination}老城步行街`,
      `${destination}城市观景台`,
      `${destination}中央广场`,
      `${destination}地标塔`,
      `${destination}传统工艺馆`,
    ],
    breakfast: (destination) => `${destination}老街早餐铺`,
    lunch: (destination) => `${destination}老字号面馆`,
    dinner: (destination) => `${destination}特色餐厅`,
    dinnerBlock: () => ({
      time: "19:00",
      activity: "晚餐后散步回酒店，顺路逛夜市",
      notes: "夜市 22 点后人流减少，注意保管随身物品",
    }),
  },
  {
    name: "深度人文",
    summary: (destination) =>
      `深度人文：避开打卡人潮，走进${destination}的老巷、博物馆与手作工坊，每天只安排 1-2 个重点。适合：喜欢在地文化、愿意慢慢逛的旅行者。`,
    themes: ["在地生活与老巷子", "博物馆与艺术空间", "手作体验与社区市集"],
    spots: (destination) => [
      `${destination}老街巷`,
      `${destination}当代艺术区`,
      `${destination}非遗工坊`,
      `${destination}市立美术馆`,
      `${destination}社区市集`,
      `${destination}百年书店`,
    ],
    breakfast: (destination) => `${destination}社区早点摊`,
    lunch: (destination) => `${destination}菜市场小吃区`,
    dinner: (destination) => `${destination}巷弄私房菜`,
    dinnerBlock: () => ({
      time: "20:00",
      activity: "茶馆或小酒馆坐一会儿，感受本地夜生活",
      notes: "部分小店只收现金，建议提前备好零钱",
    }),
  },
  {
    name: "轻松度假",
    summary: (destination) =>
      `轻松度假：以${destination}的公园、湖畔与近郊自然为主，每天只安排一个重点，留足自由时间。适合：亲子出行、想放松不赶路的旅行者。`,
    themes: ["公园散步与慢早餐", "近郊自然与湖畔", "温泉 / 咖啡与自由时间"],
    spots: (destination) => [
      `${destination}城市公园`,
      `${destination}湖畔步道`,
      `${destination}近郊山谷`,
      `${destination}森林步道`,
      `${destination}观湖平台`,
      `${destination}植物园`,
    ],
    breakfast: (destination) => `${destination}河畔咖啡早午餐`,
    lunch: (destination) => `${destination}公园轻食餐厅`,
    dinner: (destination) => `${destination}湖景餐厅`,
    dinnerBlock: () => ({
      time: "18:30",
      activity: "晚餐后回酒店休息，或带孩子去附近广场",
      notes: "亲子出行建议 21 点前返回酒店",
    }),
  },
];

function buildDay(
  input: GenerateInput,
  config: MockVariantConfig,
  dayIndex: number,
  isFirstDay: boolean,
): DayPlan {
  const { destination, budget } = input;
  const spots = config.spots(destination);
  const morningSpot = spots[((dayIndex - 1) * 2) % spots.length];
  const afternoonSpot = spots[((dayIndex - 1) * 2 + 1) % spots.length];
  const transportHint = TRANSPORT_HINT[budget];

  const blocks: TimeBlock[] = [];

  if (isFirstDay) {
    blocks.push({
      time: "08:00",
      activity: `抵达${destination}，出站后前往酒店寄存行李`,
      placeName: `${destination}站`,
      placeCategory: "transport",
      transportHint,
      notes: "酒店通常 15:00 后才能入住，可先寄存行李",
    });
  }

  blocks.push(
    {
      time: "08:30",
      activity: `酒店早餐或到附近老店吃一份本地早点`,
      placeName: config.breakfast(destination),
      placeCategory: "food",
      transportHint: "步行约 5-10 分钟",
      notes: "早餐尽量在住宿周边解决，避免一早跨区",
    },
    {
      time: "09:30",
      activity: `上午游览${morningSpot}，重点是步行可达的核心看点`,
      placeName: morningSpot,
      placeCategory: "attraction",
      transportHint,
      notes: "热门展馆建议提前 1 天线上预约",
    },
    {
      time: "12:30",
      activity: "午餐：本地人常去的小馆，避开景区正门餐厅",
      placeName: config.lunch(destination),
      placeCategory: "food",
      transportHint: "步行约 10 分钟",
      notes: "午餐后安排 20-30 分钟休息，避免连续暴走",
    },
    {
      time: "14:00",
      activity: `下午前往${afternoonSpot}，慢逛并留出拍照时间`,
      placeName: afternoonSpot,
      placeCategory: "attraction",
      transportHint,
      notes: "留意闭馆时间，多数景点 17:00 停止入场",
    },
    {
      time: "18:30",
      activity: "晚餐：选择当天行程附近的特色餐厅",
      placeName: config.dinner(destination),
      placeCategory: "food",
      transportHint: "步行或打车 10-15 分钟",
      notes: "热门餐厅建议提前取号，避开 19:00 高峰",
    },
  );

  const dinnerBlock = config.dinnerBlock(destination);
  blocks.push(
    {
      time: dinnerBlock.time,
      activity: dinnerBlock.activity,
      placeName: `${destination}住宿区域`,
      placeCategory: "hotel",
      transportHint,
      notes: dinnerBlock.notes,
    },
    {
      time: "21:30",
      activity: "返回酒店休息，第二天行程从附近区域开始",
      placeName: `${destination}酒店`,
      placeCategory: "transport",
      transportHint: "步行或打车 15 分钟内",
      notes: "睡前确认次日门票与交通班次",
    },
  );

  return {
    dayIndex,
    theme: config.themes[(dayIndex - 1) % config.themes.length],
    timeBlocks: blocks,
  };
}

export function buildMockVariants(input: GenerateInput): TripVariant[] {
  return MOCK_VARIANTS.map((config, index) => ({
    variantLabel: (["A", "B", "C"] as const)[index],
    summary: config.summary(input.destination),
    days: Array.from({ length: input.days }, (_, dayIndex) =>
      buildDay(input, config, dayIndex + 1, dayIndex === 0),
    ),
  }));
}
