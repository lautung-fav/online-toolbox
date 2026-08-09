export type ChineseConversionMode = "simplified" | "traditional";

const TRADITIONAL_TO_SIMPLIFIED: Readonly<Record<string, string>> = {
  國: "国", 學: "学", 習: "习", 體: "体", 發: "发", 門: "门", 開: "开", 關: "关", 見: "见", 聽: "听", 線: "线",
  說: "说", 話: "话", 語: "语", 讀: "读", 書: "书", 寫: "写", 電: "电", 腦: "脑", 網: "网", 頁: "页",
  會: "会", 時: "时", 間: "间", 東: "东", 西: "西", 南: "南", 北: "北", 這: "这", 個: "个", 們: "们",
  來: "来", 後: "后", 裡: "里", 過: "过", 還: "还", 進: "进", 出: "出", 長: "长", 點: "点", 無: "无",
  難: "难", 簡: "简", 風: "风", 雲: "云", 龍: "龙", 魚: "鱼", 鳥: "鸟", 車: "车", 馬: "马", 閱: "阅",
  檔: "档", 程: "程", 式: "式", 瀏覽: "浏览", 檢: "检", 查: "查", 轉: "转", 換: "换", 輸: "输", 入: "入",
  資: "资", 料: "料", 產: "产", 品: "品", 買: "买", 賣: "卖", 優: "优", 惠: "惠", 兒: "儿", 親: "亲",
  愛: "爱", 醫: "医", 藥: "药", 衛: "卫", 生: "生", 廣: "广", 場: "场", 樂: "乐", 業: "业",
  實: "实", 事: "事", 務: "务", 夢: "梦", 想: "想", 變: "变", 動: "动", 麼: "么", 於: "于",
};

const SIMPLIFIED_TO_TRADITIONAL: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(TRADITIONAL_TO_SIMPLIFIED).map(([traditional, simplified]) => [simplified, traditional]),
);

export function convertChinese(input: string, mode: ChineseConversionMode): string {
  const dictionary = mode === "simplified" ? TRADITIONAL_TO_SIMPLIFIED : SIMPLIFIED_TO_TRADITIONAL;
  return [...input].map((character) => dictionary[character] ?? character).join("");
}

export interface HanziStrokeResult {
  character: string;
  strokes: number | null;
  source: "static-common" | "unknown";
}

const COMMON_STROKES: Readonly<Record<string, number>> = {
  一: 1, 二: 2, 三: 3, 人: 2, 大: 3, 小: 3, 中: 4, 国: 8, 國: 11, 天: 4, 地: 6, 山: 3, 水: 4, 火: 4,
  木: 4, 金: 8, 土: 3, 日: 4, 月: 4, 明: 8, 好: 6, 学: 8, 學: 16, 生: 5, 活: 9, 工: 3, 具: 8,
  箱: 15, 行: 6, 李: 7, 白: 5, 云: 4, 雲: 12, 春: 9, 夏: 10, 秋: 9, 冬: 5, 風: 9, 龙: 5, 龍: 16,
};

export function lookupHanziStrokes(input: string): HanziStrokeResult[] {
  return [...input].filter((character) => /\p{Script=Han}/u.test(character)).map((character) => ({
    character,
    strokes: COMMON_STROKES[character] ?? null,
    source: COMMON_STROKES[character] ? "static-common" : "unknown",
  }));
}

export interface PoetryEntry {
  title: string;
  author: string;
  dynasty: string;
  text: string;
  tags: readonly string[];
}

export const POETRY_LIBRARY: readonly PoetryEntry[] = [
  { title: "静夜思", author: "李白", dynasty: "唐", text: "床前明月光\n疑是地上霜\n举头望明月\n低头思故乡", tags: ["思乡", "月" ] },
  { title: "春晓", author: "孟浩然", dynasty: "唐", text: "春眠不觉晓\n处处闻啼鸟\n夜来风雨声\n花落知多少", tags: ["春", "写景"] },
  { title: "登鹳雀楼", author: "王之涣", dynasty: "唐", text: "白日依山尽\n黄河入海流\n欲穷千里目\n更上一层楼", tags: ["登高", "哲理"] },
  { title: "山行", author: "杜牧", dynasty: "唐", text: "远上寒山石径斜\n白云生处有人家\n停车坐爱枫林晚\n霜叶红于二月花", tags: ["秋", "山水"] },
  { title: "咏柳", author: "贺知章", dynasty: "唐", text: "碧玉妆成一树高\n万条垂下绿丝绦\n不知细叶谁裁出\n二月春风似剪刀", tags: ["春", "咏物"] },
  { title: "望庐山瀑布", author: "李白", dynasty: "唐", text: "日照香炉生紫烟\n遥看瀑布挂前川\n飞流直下三千尺\n疑是银河落九天", tags: ["山水", "瀑布"] },
  { title: "江雪", author: "柳宗元", dynasty: "唐", text: "千山鸟飞绝\n万径人踪灭\n孤舟蓑笠翁\n独钓寒江雪", tags: ["冬", "写景"] },
  { title: "赋得古原草送别", author: "白居易", dynasty: "唐", text: "离离原上草\n一岁一枯荣\n野火烧不尽\n春风吹又生", tags: ["送别", "草"] },
  { title: "游子吟", author: "孟郊", dynasty: "唐", text: "慈母手中线\n游子身上衣\n临行密密缝\n意恐迟迟归", tags: ["母爱", "亲情"] },
  { title: "早发白帝城", author: "李白", dynasty: "唐", text: "朝辞白帝彩云间\n千里江陵一日还\n两岸猿声啼不住\n轻舟已过万重山", tags: ["行旅", "山水"] },
];

export function searchPoetry(query: string, library: readonly PoetryEntry[] = POETRY_LIBRARY): PoetryEntry[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return [...library];
  return library.filter((entry) => [entry.title, entry.author, entry.dynasty, entry.text, ...entry.tags].join(" ").toLocaleLowerCase().includes(normalized));
}

const WUBI_COMMON: Readonly<Record<string, string>> = {
  我: "trnt", 你: "wqiy", 他: "wbny", 的: "rqyy", 是: "jghu", 不: "gikf", 了: "bn", 人: "w", 在: "dhfd", 有: "def",
  这: "ypi", 个: "whj", 中: "khk", 国: "lgy", 大: "dd", 小: "ih", 上: "hhgg", 下: "ghi", 学: "ipb", 生: "tgd",
  工: "a", 具: "hw", 好: "vbg", 家: "peu", 庭: "ytf", 软: "lqwy", 件: "wrh", 文: "yygy", 字: "pbf",
};

export interface WubiLookup { character: string; code: string | null; }

export function lookupWubi(input: string): WubiLookup[] {
  return [...input].filter((character) => /\p{Script=Han}/u.test(character)).map((character) => ({ character, code: WUBI_COMMON[character] ?? null }));
}

export interface RadixOperationResult { left: string; right: string; operator: string; value: bigint; output: string; }

const RADIX_OPERATORS = ["+", "-", "*", "/", "%"] as const;

export function calculateRadix(expression: string, inputRadix: number, outputRadix: number): RadixOperationResult {
  if (!Number.isInteger(inputRadix) || inputRadix < 2 || inputRadix > 36 || !Number.isInteger(outputRadix) || outputRadix < 2 || outputRadix > 36) throw new Error("进制必须是 2 到 36 的整数。 ");
  const match = /^\s*([+-]?[0-9a-z]+)\s*([+\-*/%])\s*([+-]?[0-9a-z]+)\s*$/iu.exec(expression);
  if (!match || !RADIX_OPERATORS.includes(match[2] as typeof RADIX_OPERATORS[number])) throw new Error("只支持两个整数和一个运算符，例如 FF + 1。 ");
  const parse = (value: string): bigint => {
    const sign = value.startsWith("-") ? BigInt(-1) : BigInt(1);
    const digits = value.replace(/^[+-]/u, "").toLocaleLowerCase();
    if (!digits || [...digits].some((digit) => Number.parseInt(digit, 36) >= inputRadix || Number.isNaN(Number.parseInt(digit, 36)))) throw new Error(`输入包含超出 ${inputRadix} 进制的数字。`);
    return sign * [...digits].reduce((total, digit) => total * BigInt(inputRadix) + BigInt(Number.parseInt(digit, 36)), BigInt(0));
  };
  const left = match[1];
  const right = match[3];
  const leftValue = parse(left);
  const rightValue = parse(right);
  let value: bigint;
  switch (match[2]) {
    case "+": value = leftValue + rightValue; break;
    case "-": value = leftValue - rightValue; break;
    case "*": value = leftValue * rightValue; break;
    case "/": if (rightValue === BigInt(0)) throw new Error("除数不能为 0。 "); value = leftValue / rightValue; break;
    default: if (rightValue === BigInt(0)) throw new Error("除数不能为 0。 "); value = leftValue % rightValue;
  }
  return { left, right, operator: match[2], value, output: value.toString(outputRadix).toUpperCase() };
}

export interface CalendarCell { day: number; date: string; isCurrentMonth: boolean; isToday: boolean; }

export function createCalendar(year: number, month: number, today = new Date()): CalendarCell[] {
  if (!Number.isInteger(year) || month < 1 || month > 12) throw new Error("请输入有效的年月。 ");
  const first = new Date(year, month - 1, 1);
  const start = new Date(year, month - 1, 1 - first.getDay());
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const dateValue = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return { day: date.getDate(), date: dateValue, isCurrentMonth: date.getMonth() === month - 1 && date.getFullYear() === year, isToday: date.toDateString() === today.toDateString() };
  });
}

export function splitGroups(items: readonly string[], groupCount: number, random: () => number = Math.random): string[][] {
  const clean = items.map((item) => item.trim()).filter(Boolean);
  if (!Number.isInteger(groupCount) || groupCount < 1) throw new Error("分组数量必须是正整数。 ");
  if (!clean.length) return [];
  const shuffled = [...clean];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.max(0, Math.min(index, Math.floor(random() * (index + 1))));
    [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
  }
  return Array.from({ length: Math.min(groupCount, shuffled.length) }, () => [] as string[]).map((group, index, groups) => {
    for (let item = index; item < shuffled.length; item += groups.length) group.push(shuffled[item]);
    return group;
  });
}

export interface IdCardInfo { valid: boolean; birthDate: string | null; age: number | null; gender: "男" | "女" | null; regionCode: string | null; message: string; }

export function parseChineseIdCard(input: string, now = new Date()): IdCardInfo {
  const normalized = input.trim().toUpperCase();
  if (!/^\d{17}[0-9X]$/u.test(normalized)) return { valid: false, birthDate: null, age: null, gender: null, regionCode: null, message: "请输入 18 位身份证号码。" };
  const birthDate = `${normalized.slice(6, 10)}-${normalized.slice(10, 12)}-${normalized.slice(12, 14)}`;
  const date = new Date(`${birthDate}T00:00:00`);
  const validDate = date.getFullYear() === Number(normalized.slice(6, 10)) && date.getMonth() + 1 === Number(normalized.slice(10, 12)) && date.getDate() === Number(normalized.slice(12, 14));
  const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const checks = ["1", "0", "X", "9", "8", "7", "6", "5", "4", "3", "2"];
  const checksum = normalized.slice(0, 17).split("").reduce((total, digit, index) => total + Number(digit) * weights[index], 0);
  const valid = validDate && checks[checksum % 11] === normalized[17];
  const age = validDate ? Math.max(0, now.getFullYear() - date.getFullYear() - (now < new Date(now.getFullYear(), date.getMonth(), date.getDate()) ? 1 : 0)) : null;
  return { valid, birthDate: validDate ? birthDate : null, age, gender: validDate ? (Number(normalized[16]) % 2 ? "男" : "女") : null, regionCode: normalized.slice(0, 6), message: !validDate ? "出生日期段无效。" : valid ? "校验通过（仅校验格式、日期和校验码）。" : "校验码不匹配。" };
}

export function calculatePetAge(kind: "dog" | "cat", petYears: number): { humanYears: number; note: string } {
  if (!Number.isFinite(petYears) || petYears < 0) throw new Error("宠物年龄不能为负数。 ");
  const humanYears = kind === "dog" ? (petYears <= 1 ? petYears * 15 : petYears <= 2 ? 15 + (petYears - 1) * 9 : 24 + (petYears - 2) * 5) : petYears <= 1 ? petYears * 15 : petYears <= 2 ? 15 + (petYears - 1) * 9 : 24 + (petYears - 2) * 4;
  return { humanYears: Math.round(humanYears * 10) / 10, note: "这是按常见简化换算的娱乐性估算，不代替兽医或品种/体型评估。" };
}

export interface GarbageEntry { name: string; category: "可回收物" | "有害垃圾" | "厨余垃圾" | "其他垃圾"; note: string; }

export const GARBAGE_LIBRARY: readonly GarbageEntry[] = [
  { name: "纸箱", category: "可回收物", note: "去除明显油污并压扁。" }, { name: "塑料瓶", category: "可回收物", note: "倒空内容物并尽量压扁。" },
  { name: "玻璃瓶", category: "可回收物", note: "破碎玻璃请包好并按当地要求投放。" }, { name: "旧衣服", category: "可回收物", note: "干净、可回收纺织物。" },
  { name: "电池", category: "有害垃圾", note: "以当地目录和投放点要求为准。" }, { name: "过期药品", category: "有害垃圾", note: "不要混入生活垃圾或下水道。" },
  { name: "剩饭剩菜", category: "厨余垃圾", note: "尽量沥干汤水，去除包装。" }, { name: "果皮", category: "厨余垃圾", note: "大骨头等分类可能因地区不同。" },
  { name: "烟头", category: "其他垃圾", note: "确认完全熄灭后投放。" }, { name: "污染纸巾", category: "其他垃圾", note: "干净纸张和污染纸巾分类不同。" },
];

export function searchGarbage(query: string, library: readonly GarbageEntry[] = GARBAGE_LIBRARY): GarbageEntry[] {
  const normalized = query.trim().toLocaleLowerCase();
  return normalized ? library.filter((entry) => `${entry.name} ${entry.category} ${entry.note}`.toLocaleLowerCase().includes(normalized)) : [...library];
}

export function formatStopwatch(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds));
  const minutes = Math.floor(total / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const centiseconds = Math.floor((total % 1000) / 10);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
}
