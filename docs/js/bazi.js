const TIAN_GAN = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const DI_ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const SHENG_XIAO = ["鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"];

const GAN_WUXING = {
  甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土",
  己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水"
};

const ZHI_WUXING = {
  子: "水", 丑: "土", 寅: "木", 卯: "木", 辰: "土", 巳: "火",
  午: "火", 未: "土", 申: "金", 酉: "金", 戌: "土", 亥: "水"
};

const JIE_C21 = [5.4055, 3.87, 5.63, 4.81, 5.52, 5.678, 7.108, 7.5, 7.646, 8.318, 7.438, 7.18];
const JIE_C20 = [6.11, 4.6295, 6.3826, 5.59, 6.318, 6.5, 7.928, 8.35, 8.44, 9.098, 8.218, 7.9];

function solarTermDay(year, month) {
  const y = year % 100;
  const c = (year >= 2000 ? JIE_C21 : JIE_C20)[month - 1];
  const leapCount = Math.trunc((month <= 2 ? y - 1 : y) / 4);
  let day = Math.trunc(y * 0.2422 + c) - leapCount;
  if (year === 2026 && month === 2) day -= 1;
  else if (year === 2019 && month === 1) day -= 1;
  else if (year === 2008 && month === 5) day += 1;
  else if (year === 2016 && month === 7) day += 1;
  else if (year === 2002 && month === 8) day += 1;
  return day;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function calculateBaZi(date) {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hour = date.getHours();
  const minute = date.getMinutes();

  // 1. 年柱干支 (以立春为界)
  const lichunDay = solarTermDay(year, 2);
  const baziYear = month < 2 || (month === 2 && day < lichunDay) ? year - 1 : year;
  const yearGanIdx = (((baziYear - 4) % 10) + 10) % 10;
  const yearZhiIdx = (((baziYear - 4) % 12) + 12) % 12;
  const yearGan = TIAN_GAN[yearGanIdx];
  const yearZhi = DI_ZHI[yearZhiIdx];
  const yearPillar = `${yearGan}${yearZhi}`;
  const shengxiao = SHENG_XIAO[yearZhiIdx];

  // 2. 月柱 (按十二节令交节与五虎遁月，1=寅月 ... 12=丑月)
  const termDay = solarTermDay(year, month);
  let monthNum;
  if (day >= termDay) {
    monthNum = month === 1 ? 12 : month - 1;
  } else {
    monthNum = month === 1 ? 11 : month === 2 ? 12 : month - 2;
  }
  const monthGanStartIdx = ((yearGanIdx % 5) * 2 + 2) % 10;
  const monthZhiIdx = (monthNum + 1) % 12;
  const monthGan = TIAN_GAN[(monthGanStartIdx + monthNum - 1) % 10];
  const monthZhi = DI_ZHI[monthZhiIdx];
  const monthPillar = `${monthGan}${monthZhi}`;

  // 3. 日柱 (高斯儒略日简算法)
  const a = Math.trunc((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jdn =
    day +
    Math.trunc((153 * m + 2) / 5) +
    365 * y +
    Math.trunc(y / 4) -
    Math.trunc(y / 100) +
    Math.trunc(y / 400) -
    32045;
  const dayGan = TIAN_GAN[((jdn % 10) + 9) % 10];
  const dayZhi = DI_ZHI[((jdn % 12) + 1) % 12];
  const dayPillar = `${dayGan}${dayZhi}`;

  // 4. 时柱 (五鼠遁日起时)
  const dayGanIdx = Math.max(0, TIAN_GAN.indexOf(dayGan));
  const hourZhiIdx = Math.trunc(((hour + 1) % 24) / 2);
  const hourGanStartIdx = ((dayGanIdx % 5) * 2) % 10;
  const hourGan = TIAN_GAN[(hourGanStartIdx + hourZhiIdx) % 10];
  const hourZhi = DI_ZHI[hourZhiIdx];
  const hourPillar = `${hourGan}${hourZhi}`;
  const baziPillars = [yearPillar, monthPillar, dayPillar, hourPillar];

  // 5. 统计五行
  const wxCounts = { 金: 0, 木: 0, 水: 0, 火: 0, 土: 0 };
  for (const p of baziPillars) {
    const chars = Array.from(p);
    const w1 = GAN_WUXING[chars[0]];
    const w2 = ZHI_WUXING[chars[1]];
    if (w1) wxCounts[w1] += 1;
    if (w2) wxCounts[w2] += 1;
  }

  const missing = ["金", "木", "水", "火", "土"].filter((k) => wxCounts[k] === 0);
  const dayWx = GAN_WUXING[dayGan] || "木";

  let favorable = [];
  if (missing.length > 0) {
    favorable = missing;
  } else {
    const sameAndResource = {
      木: ["水", "木"],
      火: ["木", "火"],
      土: ["火", "土"],
      金: ["土", "金"],
      水: ["金", "水"]
    };
    const friends = sameAndResource[dayWx] || [];
    const strength = friends.reduce((acc, w) => acc + (wxCounts[w] || 0), 0);
    if (strength >= 4) {
      const exhaust = {
        木: ["火", "土", "金"],
        火: ["土", "金", "水"],
        土: ["金", "水", "木"],
        金: ["水", "木", "火"],
        水: ["木", "火", "土"]
      };
      favorable = exhaust[dayWx] || ["水"];
    } else {
      favorable = friends;
    }
  }

  const solarDateStr = `${year}年${pad2(month)}月${pad2(day)}日 ${pad2(hour)}:${pad2(minute)}`;
  const summary =
    `日主天干属【${dayGan}】(${dayWx})，` +
    (missing.length === 0
      ? `五行平和，喜用【${favorable.join("、")}】。`
      : `五行缺【${missing.join("、")}】，起名宜优先补益【${favorable.join("、")}】。`);

  return {
    solarDateStr,
    lunarDateStr: `${yearPillar}年`,
    shengxiao,
    bazi: baziPillars,
    dayGan,
    dayGanWuxing: dayWx,
    missingWuxing: missing,
    favorableWuxing: favorable,
    wxCounts,
    summary
  };
}
