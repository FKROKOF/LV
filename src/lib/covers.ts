/**
 * 目的地城市封面图映射。
 *
 * 解析顺序：城市专属图 → 省份代表图 → null（由卡片回退为城市色系渐变）。
 * 所有图片均为 public/covers 下的本地静态资源，不使用外链。
 */

/** 城市专属封面 */
const CITY_COVERS: Record<string, string> = {
  北京: "/covers/beijing.jpg",
  上海: "/covers/shanghai.jpg",
  天津: "/covers/tianjin.jpg",
  重庆: "/covers/chongqing.jpg",
  广州: "/covers/guangzhou.jpg",
  成都: "/covers/chengdu.jpg",
  杭州: "/covers/hangzhou.jpg",
  南京: "/covers/nanjing.jpg",
  苏州: "/covers/suzhou.jpg",
  武汉: "/covers/wuhan.jpg",
  长沙: "/covers/changsha.jpg",
  西安: "/covers/xian.jpg",
  桂林: "/covers/guilin.jpg",
  三亚: "/covers/sanya.jpg",
  厦门: "/covers/xiamen.jpg",
  大理: "/covers/dali.jpg",
  昆明: "/covers/kunming.jpg",
  哈尔滨: "/covers/harbin.jpg",
  石家庄: "/covers/shijiazhuang.jpg",
  太原: "/covers/taiyuan.jpg",
  呼和浩特: "/covers/hohhot.jpg",
  沈阳: "/covers/shenyang.jpg",
  长春: "/covers/changchun.jpg",
  合肥: "/covers/hefei.jpg",
  南昌: "/covers/nanchang.jpg",
  济南: "/covers/jinan.jpg",
  郑州: "/covers/zhengzhou.jpg",
  贵阳: "/covers/guiyang.jpg",
  拉萨: "/covers/lhasa.jpg",
  兰州: "/covers/lanzhou.jpg",
  西宁: "/covers/xining.jpg",
  银川: "/covers/yinchuan.jpg",
  乌鲁木齐: "/covers/urumqi.jpg",
  香港: "/covers/hongkong.jpg",
  澳门: "/covers/macau.jpg",
  台北: "/covers/taipei.jpg",
};

/** 省份代表封面（用于未单独收录的城市） */
export const PROVINCE_COVERS: Record<string, string> = {
  北京: "/covers/beijing.jpg",
  天津: "/covers/tianjin.jpg",
  河北: "/covers/shijiazhuang.jpg",
  山西: "/covers/taiyuan.jpg",
  内蒙古: "/covers/hohhot.jpg",
  辽宁: "/covers/shenyang.jpg",
  吉林: "/covers/changchun.jpg",
  黑龙江: "/covers/harbin.jpg",
  上海: "/covers/shanghai.jpg",
  江苏: "/covers/nanjing.jpg",
  浙江: "/covers/hangzhou.jpg",
  安徽: "/covers/hefei.jpg",
  福建: "/covers/xiamen.jpg",
  江西: "/covers/nanchang.jpg",
  山东: "/covers/jinan.jpg",
  河南: "/covers/zhengzhou.jpg",
  湖北: "/covers/wuhan.jpg",
  湖南: "/covers/changsha.jpg",
  广东: "/covers/guangzhou.jpg",
  广西: "/covers/guilin.jpg",
  海南: "/covers/sanya.jpg",
  重庆: "/covers/chongqing.jpg",
  四川: "/covers/chengdu.jpg",
  贵州: "/covers/guiyang.jpg",
  云南: "/covers/dali.jpg",
  西藏: "/covers/lhasa.jpg",
  陕西: "/covers/xian.jpg",
  甘肃: "/covers/lanzhou.jpg",
  青海: "/covers/xining.jpg",
  宁夏: "/covers/yinchuan.jpg",
  新疆: "/covers/urumqi.jpg",
  香港: "/covers/hongkong.jpg",
  澳门: "/covers/macau.jpg",
  台湾: "/covers/taipei.jpg",
};

/** 城市 → 所属省级行政区（覆盖全国地级及以上城市） */
export const CITY_PROVINCE: Record<string, string> = {
  // 直辖市
  北京: "北京",
  上海: "上海",
  天津: "天津",
  重庆: "重庆",
  // 河北
  石家庄: "河北",
  唐山: "河北",
  秦皇岛: "河北",
  邯郸: "河北",
  邢台: "河北",
  保定: "河北",
  张家口: "河北",
  承德: "河北",
  沧州: "河北",
  廊坊: "河北",
  衡水: "河北",
  雄安: "河北",
  // 山西
  太原: "山西",
  大同: "山西",
  阳泉: "山西",
  长治: "山西",
  晋城: "山西",
  朔州: "山西",
  晋中: "山西",
  运城: "山西",
  忻州: "山西",
  临汾: "山西",
  吕梁: "山西",
  // 内蒙古
  呼和浩特: "内蒙古",
  包头: "内蒙古",
  乌海: "内蒙古",
  赤峰: "内蒙古",
  通辽: "内蒙古",
  鄂尔多斯: "内蒙古",
  呼伦贝尔: "内蒙古",
  巴彦淖尔: "内蒙古",
  乌兰察布: "内蒙古",
  兴安盟: "内蒙古",
  锡林郭勒: "内蒙古",
  阿拉善: "内蒙古",
  // 辽宁
  沈阳: "辽宁",
  大连: "辽宁",
  鞍山: "辽宁",
  抚顺: "辽宁",
  本溪: "辽宁",
  丹东: "辽宁",
  锦州: "辽宁",
  营口: "辽宁",
  阜新: "辽宁",
  辽阳: "辽宁",
  盘锦: "辽宁",
  铁岭: "辽宁",
  朝阳: "辽宁",
  葫芦岛: "辽宁",
  // 吉林
  长春: "吉林",
  吉林市: "吉林",
  吉林: "吉林",
  四平: "吉林",
  辽源: "吉林",
  通化: "吉林",
  白山: "吉林",
  松原: "吉林",
  白城: "吉林",
  延边: "吉林",
  // 黑龙江
  哈尔滨: "黑龙江",
  齐齐哈尔: "黑龙江",
  鸡西: "黑龙江",
  鹤岗: "黑龙江",
  双鸭山: "黑龙江",
  大庆: "黑龙江",
  伊春: "黑龙江",
  佳木斯: "黑龙江",
  七台河: "黑龙江",
  牡丹江: "黑龙江",
  黑河: "黑龙江",
  绥化: "黑龙江",
  大兴安岭: "黑龙江",
  // 江苏
  南京: "江苏",
  无锡: "江苏",
  徐州: "江苏",
  常州: "江苏",
  苏州: "江苏",
  南通: "江苏",
  连云港: "江苏",
  淮安: "江苏",
  盐城: "江苏",
  扬州: "江苏",
  镇江: "江苏",
  泰州: "江苏",
  宿迁: "江苏",
  // 浙江
  杭州: "浙江",
  宁波: "浙江",
  温州: "浙江",
  嘉兴: "浙江",
  湖州: "浙江",
  绍兴: "浙江",
  金华: "浙江",
  衢州: "浙江",
  舟山: "浙江",
  台州: "浙江",
  丽水: "浙江",
  // 安徽
  合肥: "安徽",
  芜湖: "安徽",
  蚌埠: "安徽",
  淮南: "安徽",
  马鞍山: "安徽",
  淮北: "安徽",
  铜陵: "安徽",
  安庆: "安徽",
  黄山: "安徽",
  滁州: "安徽",
  阜阳: "安徽",
  宿州: "安徽",
  六安: "安徽",
  亳州: "安徽",
  池州: "安徽",
  宣城: "安徽",
  // 福建
  福州: "福建",
  厦门: "福建",
  莆田: "福建",
  三明: "福建",
  泉州: "福建",
  漳州: "福建",
  南平: "福建",
  龙岩: "福建",
  宁德: "福建",
  // 江西
  南昌: "江西",
  景德镇: "江西",
  萍乡: "江西",
  九江: "江西",
  新余: "江西",
  鹰潭: "江西",
  赣州: "江西",
  吉安: "江西",
  宜春: "江西",
  抚州: "江西",
  上饶: "江西",
  // 山东
  济南: "山东",
  青岛: "山东",
  淄博: "山东",
  枣庄: "山东",
  东营: "山东",
  烟台: "山东",
  潍坊: "山东",
  济宁: "山东",
  泰安: "山东",
  威海: "山东",
  日照: "山东",
  临沂: "山东",
  德州: "山东",
  聊城: "山东",
  滨州: "山东",
  菏泽: "山东",
  // 河南
  郑州: "河南",
  开封: "河南",
  洛阳: "河南",
  平顶山: "河南",
  安阳: "河南",
  鹤壁: "河南",
  新乡: "河南",
  焦作: "河南",
  濮阳: "河南",
  许昌: "河南",
  漯河: "河南",
  三门峡: "河南",
  南阳: "河南",
  商丘: "河南",
  信阳: "河南",
  周口: "河南",
  驻马店: "河南",
  济源: "河南",
  // 湖北
  武汉: "湖北",
  黄石: "湖北",
  十堰: "湖北",
  宜昌: "湖北",
  襄阳: "湖北",
  鄂州: "湖北",
  荆门: "湖北",
  孝感: "湖北",
  荆州: "湖北",
  黄冈: "湖北",
  咸宁: "湖北",
  随州: "湖北",
  恩施: "湖北",
  仙桃: "湖北",
  潜江: "湖北",
  天门: "湖北",
  神农架: "湖北",
  // 湖南
  长沙: "湖南",
  株洲: "湖南",
  湘潭: "湖南",
  衡阳: "湖南",
  邵阳: "湖南",
  岳阳: "湖南",
  常德: "湖南",
  张家界: "湖南",
  益阳: "湖南",
  郴州: "湖南",
  永州: "湖南",
  怀化: "湖南",
  娄底: "湖南",
  湘西: "湖南",
  // 广东
  广州: "广东",
  韶关: "广东",
  深圳: "广东",
  珠海: "广东",
  汕头: "广东",
  佛山: "广东",
  江门: "广东",
  湛江: "广东",
  茂名: "广东",
  肇庆: "广东",
  惠州: "广东",
  梅州: "广东",
  汕尾: "广东",
  河源: "广东",
  阳江: "广东",
  清远: "广东",
  东莞: "广东",
  中山: "广东",
  潮州: "广东",
  揭阳: "广东",
  云浮: "广东",
  // 广西
  南宁: "广西",
  柳州: "广西",
  桂林: "广西",
  梧州: "广西",
  北海: "广西",
  防城港: "广西",
  钦州: "广西",
  贵港: "广西",
  玉林: "广西",
  百色: "广西",
  贺州: "广西",
  河池: "广西",
  来宾: "广西",
  崇左: "广西",
  // 海南
  海口: "海南",
  三亚: "海南",
  三沙: "海南",
  儋州: "海南",
  琼海: "海南",
  文昌: "海南",
  万宁: "海南",
  东方: "海南",
  五指山: "海南",
  陵水: "海南",
  // 四川
  成都: "四川",
  自贡: "四川",
  攀枝花: "四川",
  泸州: "四川",
  德阳: "四川",
  绵阳: "四川",
  广元: "四川",
  遂宁: "四川",
  内江: "四川",
  乐山: "四川",
  南充: "四川",
  眉山: "四川",
  宜宾: "四川",
  广安: "四川",
  达州: "四川",
  雅安: "四川",
  巴中: "四川",
  资阳: "四川",
  阿坝: "四川",
  甘孜: "四川",
  凉山: "四川",
  // 贵州
  贵阳: "贵州",
  六盘水: "贵州",
  遵义: "贵州",
  安顺: "贵州",
  毕节: "贵州",
  铜仁: "贵州",
  黔西南: "贵州",
  黔东南: "贵州",
  黔南: "贵州",
  // 云南
  昆明: "云南",
  曲靖: "云南",
  玉溪: "云南",
  保山: "云南",
  昭通: "云南",
  丽江: "云南",
  普洱: "云南",
  临沧: "云南",
  楚雄: "云南",
  红河: "云南",
  文山: "云南",
  西双版纳: "云南",
  大理: "云南",
  德宏: "云南",
  怒江: "云南",
  迪庆: "云南",
  // 西藏
  拉萨: "西藏",
  日喀则: "西藏",
  昌都: "西藏",
  林芝: "西藏",
  山南: "西藏",
  那曲: "西藏",
  阿里: "西藏",
  // 陕西
  西安: "陕西",
  铜川: "陕西",
  宝鸡: "陕西",
  咸阳: "陕西",
  渭南: "陕西",
  延安: "陕西",
  汉中: "陕西",
  榆林: "陕西",
  安康: "陕西",
  商洛: "陕西",
  // 甘肃
  兰州: "甘肃",
  嘉峪关: "甘肃",
  金昌: "甘肃",
  白银: "甘肃",
  天水: "甘肃",
  武威: "甘肃",
  张掖: "甘肃",
  平凉: "甘肃",
  酒泉: "甘肃",
  庆阳: "甘肃",
  定西: "甘肃",
  陇南: "甘肃",
  临夏: "甘肃",
  甘南: "甘肃",
  // 青海
  西宁: "青海",
  海东: "青海",
  海北: "青海",
  黄南: "青海",
  海南州: "青海",
  果洛: "青海",
  玉树: "青海",
  海西: "青海",
  // 宁夏
  银川: "宁夏",
  石嘴山: "宁夏",
  吴忠: "宁夏",
  固原: "宁夏",
  中卫: "宁夏",
  // 新疆
  乌鲁木齐: "新疆",
  克拉玛依: "新疆",
  吐鲁番: "新疆",
  哈密: "新疆",
  昌吉: "新疆",
  博尔塔拉: "新疆",
  巴音郭楞: "新疆",
  阿克苏: "新疆",
  克孜勒苏: "新疆",
  喀什: "新疆",
  和田: "新疆",
  伊犁: "新疆",
  塔城: "新疆",
  阿勒泰: "新疆",
  石河子: "新疆",
  // 港澳台
  香港: "香港",
  澳门: "澳门",
  台北: "台湾",
  新北: "台湾",
  桃园: "台湾",
  台中: "台湾",
  台南: "台湾",
  高雄: "台湾",
  基隆: "台湾",
  新竹: "台湾",
  嘉义: "台湾",
  花莲: "台湾",
  台东: "台湾",
  宜兰: "台湾",
  屏东: "台湾",
  澎湖: "台湾",
};

/** 去除行政区划后缀，如「北京市」→「北京」 */
const ADMIN_SUFFIX = /(特别行政区|自治区|自治州|自治县|地区|林区|新区|市|盟|县|区)$/;
/** 目的地可能填写多个城市，取第一个 */
const SEPARATORS = /[、,，/|｜·・\-—~～]/;

function stripAdminSuffix(value: string) {
  let next = value;
  for (let i = 0; i < 2; i += 1) {
    const stripped = next.replace(ADMIN_SUFFIX, "");
    if (stripped === next) break;
    next = stripped;
  }
  return next;
}

export function findCityKey(input: string): string | null {
  const candidates = new Set([input, stripAdminSuffix(input)]);

  for (const key of Object.keys(CITY_COVERS)) {
    if (candidates.has(key)) return key;
  }
  for (const key of Object.keys(CITY_PROVINCE)) {
    if (candidates.has(key)) return key;
  }

  // 「大理白族自治州」「湘西土家族苗族自治州」等长名称按已知城市前缀匹配
  let matched: string | null = null;
  for (const value of Array.from(candidates)) {
    for (const key of Object.keys(CITY_PROVINCE)) {
      if (value.startsWith(key) && (!matched || key.length > matched.length)) {
        matched = key;
      }
    }
  }
  return matched;
}

/**
 * 根据目的地解析本地封面图路径，无法匹配时返回 null（调用方回退渐变封面）。
 */
export function resolveCityCover(destination: string | null | undefined): string | null {
  if (!destination) return null;

  const normalized = destination.replace(/\s+/g, "").trim();
  if (!normalized) return null;

  const segments = normalized.split(SEPARATORS).filter(Boolean);
  const targets = [normalized, ...segments];

  for (const target of targets) {
    const cityKey = findCityKey(target);
    if (!cityKey) continue;

    const direct = CITY_COVERS[cityKey];
    if (direct) return direct;

    const province = CITY_PROVINCE[cityKey];
    if (province && PROVINCE_COVERS[province]) return PROVINCE_COVERS[province];
  }

  return null;
}
