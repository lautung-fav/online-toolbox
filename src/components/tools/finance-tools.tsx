"use client";

import { useMemo, useState } from "react";
// ticket #19：SI 词头换算复用电子工程共享库（parseSI/formatSI 为纯函数；跨组组件层 import，经确认无架构冲突）。
import { SI_PREFIXES, SI_PREFIX_MULTIPLIERS, formatSI, formatSignificant, parseSI } from "@/lib/ee-utils";
// ticket #26：11 类单位换算注册表与 convert 纯函数（单一数据源，UI 只做消费）。
import { UNIT_CATEGORIES, convert, getUnitCategory } from "@/lib/unit-convert";
import { CopyButton, ToolError, ToolLabel } from "./shared";

export function FinanceTools({ toolId }: { toolId: string }) {
  if (toolId === "calculator") return <ExpressionCalculator />;
  if (toolId === "unit") return <UnitConverter />;
  if (toolId === "age-calc") return <AgeCalculator />;
  if (toolId === "numcn") return <ChineseAmount />;
  if (toolId === "compound") return <CompoundCalculator />;
  if (["mortgage", "car-loan", "consumer-loan", "loan-rate"].includes(toolId)) return <LoanCalculator kind={toolId} />;
  if (toolId === "fire-calc") return <FireCalculator />;
  if (toolId === "discount" || toolId === "final-price") return <DiscountCalculator />;
  if (toolId === "aa-split") return <AaSplit />;
  if (toolId === "vat-split") return <VatSplit />;
  if (toolId === "margin-calc") return <MarginCalculator />;
  if (toolId === "roi-calc") return <RoiCalculator />;
  if (toolId === "job-worth") return <JobWorth />;
  if (["floor-material-calc", "tile-material-calc", "paint-material-calc", "wallpaper-calc"].includes(toolId)) return <MaterialCalculator kind={toolId} />;
  if (toolId === "shoe-size") return <ShoeSize />;
  if (toolId === "clothing-size") return <ClothingSize />;
  return null;
}

function NumberField({ id, label, value, onChange, step = 1, min = 0 }: { id: string; label: string; value: number; onChange: (value: number) => void; step?: number; min?: number }) {
  return <div><ToolLabel htmlFor={id}>{label}</ToolLabel><input className="tool-input" id={id} min={min} onChange={(event) => onChange(Number(event.target.value))} step={step} type="number" value={value} /></div>;
}

function Output({ label, value, error }: { label: string; value: string; error?: string }) {
  return <div className="tool-panel"><ToolLabel>{label}</ToolLabel>{error ? <ToolError>{error}</ToolError> : <div className="result-box">{value || "请输入数据"}</div>}{!error && <div className="tool-actions"><CopyButton text={value} /></div>}</div>;
}

function ExpressionCalculator() {
  const [expression, setExpression] = useState("(120 + 80) * 1.13");
  const result = useMemo(() => {
    if (!/^[0-9+\-*/%().\s]+$/u.test(expression)) return "只允许数字、括号和四则运算符";
    try {
      const value = Function(`"use strict"; return (${expression})`)();
      return Number.isFinite(value) ? String(Number(value.toFixed(12))) : "结果不是有限数字";
    } catch {
      return "表达式无法计算";
    }
  }, [expression]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="expression">表达式</ToolLabel><input className="tool-input" id="expression" onChange={(event) => setExpression(event.target.value)} value={expression} /><p>支持 +、-、×、÷、%、括号；输入只在浏览器内计算。</p></div><Output label="计算结果" value={result} /></div>;
}

// ticket #26：单位选项统一展示「符号 · 中文名」，惯例约值（psi/mmHg/hp/lb-ft³）追加「（约）」标注。
// 参数用结构化类型以同时兼容线性与仿射（温度）单位定义。
function unitOptionLabel(unit: { symbol: string; label: string; approx?: boolean }): string {
  return `${unit.symbol} · ${unit.label}${unit.approx ? "（约）" : ""}`;
}

// ticket #19：SI 词头换算（对齐本地版 units.html）——
// 词头阶梯与乘数统一取自 ee-utils 的 SI_PREFIXES / SI_PREFIX_MULTIPLIERS，此处只派生 select 选项文案。
// 历史差异说明：旧本地乘数表是 ee-utils 全表的子集（无 K/U/N/P 大小写别名与 R/r 小数点简写）；
// 换算器的查表键只来自下方 select 的 9 个选项，故共用全表后行为不变。
const SUPERSCRIPT: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
const SI_PREFIX_OPTIONS = SI_PREFIXES.map(({ p, e }) => ({
  value: p === "µ" ? "u" : p,
  label: `${p || "无"}（10${String(e).split("").map((char) => SUPERSCRIPT[char] ?? char).join("")}）`,
  display: p,
}));

function SiPrefixSelect({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return <div><ToolLabel htmlFor={id}>{label}</ToolLabel><select className="tool-select" id={id} onChange={(event) => onChange(event.target.value)} value={value}>{SI_PREFIX_OPTIONS.map((prefix) => <option key={prefix.value || "none"} value={prefix.value}>{prefix.label}</option>)}</select></div>;
}

function SiPrefixConverter({ modeSelect }: { modeSelect: React.ReactNode }) {
  const [siValue, setSiValue] = useState("100");
  const [siFrom, setSiFrom] = useState("u");
  const [siTo, setSiTo] = useState("");
  const [siUnit, setSiUnit] = useState("F");
  const parsed = useMemo(() => {
    const raw = siValue.trim();
    const entries: string[] = [];
    const notes: string[] = [];
    if (!raw) return { entries, notes, error: "" };
    const base = parseSI(raw);
    const plainNumber = Number(raw);
    const hasOwnPrefix = Number.isFinite(base) && !(Number.isFinite(plainNumber) && plainNumber === base);
    if (!Number.isFinite(base)) return { entries, notes, error: "数值无法解析（支持 4k7 / 100n / 10mV / 1e-6 等工程写法）。" };
    const fromMultiplier = SI_PREFIX_MULTIPLIERS[siFrom] ?? 1;
    const value = hasOwnPrefix ? base : plainNumber * fromMultiplier;
    if (hasOwnPrefix) notes.push("检测到输入自带词头，已按其解析（忽略「输入词头」选择）。");
    const toPrefix = SI_PREFIX_OPTIONS.find((prefix) => prefix.value === siTo);
    const toMultiplier = SI_PREFIX_MULTIPLIERS[siTo] ?? 1;
    const unitText = siUnit.trim();
    const target = value / toMultiplier;
    entries.push(`换算结果：${formatSignificant(target, 6)} ${toPrefix?.display ?? ""}${unitText}`.trimEnd());
    entries.push(`标准写法：${formatSI(value, unitText, 5)}`);
    entries.push(`科学计数法：${value.toExponential(4)} ${unitText}`.trimEnd());
    return { entries, notes, error: "" };
  }, [siFrom, siTo, siUnit, siValue]);
  return <div className="tool-workspace-grid"><div className="tool-panel">{modeSelect}<ToolLabel htmlFor="si-value">数值</ToolLabel><input className="tool-input" id="si-value" onChange={(event) => setSiValue(event.target.value)} placeholder="如 4k7 / 100n / 1e-6" value={siValue} /><div className="field-grid"><SiPrefixSelect id="si-from" label="输入词头" onChange={setSiFrom} value={siFrom} /><SiPrefixSelect id="si-to" label="目标词头" onChange={setSiTo} value={siTo} /></div><ToolLabel htmlFor="si-unit">单位（可选）</ToolLabel><input className="tool-input" id="si-unit" onChange={(event) => setSiUnit(event.target.value)} placeholder="如 Ω / F / Hz" value={siUnit} /><p>支持工程写法：自带词头的输入（如 4k7、10mV）会自动解析；纯数字按「输入词头」换算。全部在浏览器内完成。</p></div><div className="tool-panel"><ToolLabel>SI 词头换算</ToolLabel>{parsed.entries.length ? <div className="result-box">{parsed.entries.join("\n")}</div> : <div className="result-box muted">输入数值即可换算。</div>}{parsed.notes.map((note) => <p key={note}>{note}</p>)}{parsed.error && <p className="tool-error" role="alert">{parsed.error}</p>}{parsed.entries.length > 0 && <div className="tool-actions"><CopyButton text={parsed.entries.join("\n")} /></div>}</div></div>;
}

function UnitConverter() {
  // ticket #26：换算模式从「长度」扩为 11 类类别换算（数据源 lib/unit-convert），
  // 长度默认 m→cm 行为保持不变；ticket #19 的 SI 词头换算模式行为不变。
  const [mode, setMode] = useState<"category" | "si">("category");
  const [categoryId, setCategoryId] = useState("length");
  const [value, setValue] = useState(1);
  const [from, setFrom] = useState("m");
  const [to, setTo] = useState("cm");
  const conversion = useMemo(() => {
    const active = getUnitCategory(categoryId);
    if (!active) return { result: "", error: "未知单位类别" };
    try {
      return { result: `${convert(value, from, to, active.id).toLocaleString("zh-CN", { maximumFractionDigits: 8 })} ${to}`, error: "" };
    } catch (error) {
      return { result: "", error: error instanceof Error ? error.message : "换算失败" };
    }
  }, [categoryId, from, to, value]);
  const selectCategory = (nextId: string) => {
    const next = getUnitCategory(nextId);
    if (!next) return;
    setCategoryId(nextId);
    setFrom(next.defaultFrom);
    setTo(next.defaultTo);
  };
  const modeSelect = <><ToolLabel htmlFor="unit-mode">换算模式</ToolLabel><select className="tool-select" id="unit-mode" onChange={(event) => setMode(event.target.value as "category" | "si")} value={mode}><option value="category">类别换算（长度/面积/质量等 11 类）</option><option value="si">SI 词头（4k7 / 100n / 10mV）</option></select></>;
  if (mode === "si") return <SiPrefixConverter modeSelect={modeSelect} />;
  const category = getUnitCategory(categoryId);
  if (!category) return null;
  return <div className="tool-workspace-grid"><div className="tool-panel">{modeSelect}<div><ToolLabel htmlFor="unit-category">类别</ToolLabel><select className="tool-select" id="unit-category" onChange={(event) => selectCategory(event.target.value)} value={category.id}>{UNIT_CATEGORIES.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></div><NumberField id="unit-value" label="数值" value={value} onChange={setValue} /><div className="field-grid"><div><ToolLabel htmlFor="unit-from">从</ToolLabel><select className="tool-select" id="unit-from" onChange={(event) => setFrom(event.target.value)} value={from}>{category.units.map((unit) => <option key={unit.symbol} value={unit.symbol}>{unitOptionLabel(unit)}</option>)}</select></div><div><ToolLabel htmlFor="unit-to">换算为</ToolLabel><select className="tool-select" id="unit-to" onChange={(event) => setTo(event.target.value)} value={to}>{category.units.map((unit) => <option key={unit.symbol} value={unit.symbol}>{unitOptionLabel(unit)}</option>)}</select></div></div>{category.note && <p>{category.note}</p>}</div><Output label="换算结果" error={conversion.error} value={conversion.result} /></div>;
}

function AgeCalculator() {
  const [birth, setBirth] = useState("1990-01-01");
  const age = useMemo(() => {
    const date = new Date(`${birth}T00:00:00`);
    const now = new Date();
    if (Number.isNaN(date.getTime())) return null;
    let years = now.getFullYear() - date.getFullYear();
    const beforeBirthday = now < new Date(now.getFullYear(), date.getMonth(), date.getDate());
    if (beforeBirthday) years -= 1;
    return years >= 0 ? years : null;
  }, [birth]);
  return <div className="tool-workspace-grid"><div className="tool-panel"><ToolLabel htmlFor="birth-date">出生日期</ToolLabel><input className="tool-input" id="birth-date" onChange={(event) => setBirth(event.target.value)} type="date" value={birth} /></div><Output label="周岁" value={age === null ? "日期无效" : `${age} 岁`} /></div>;
}

const chineseDigits = ["零", "壹", "贰", "叁", "肆", "伍", "陆", "柒", "捌", "玖"];
function amountToChinese(value: number): string {
  if (!Number.isFinite(value) || value < 0 || value >= 100_000_000_000_000) return "请输入 0 到 99999999999999 之间的金额";
  const [integerPart, decimalPart = ""] = value.toFixed(2).split(".");
  const units = ["", "拾", "佰", "仟", "万", "拾", "佰", "仟", "亿", "拾", "佰", "仟", "兆", "拾", "佰", "仟"];
  let result = "";
  let zero = false;
  for (let index = 0; index < integerPart.length; index += 1) {
    const digit = Number(integerPart[integerPart.length - index - 1]);
    const unit = units[index];
    if (digit === 0) zero = true;
    else { if (zero && result) result = "零" + result; zero = false; result = chineseDigits[digit] + unit + result; }
    if (index === 3 || index === 7 || index === 11) result = unit === "仟" && result.startsWith("仟") ? result.slice(1) : result;
  }
  result = result.replace(/零+(?=万|亿|兆)/gu, "").replace(/(万|亿|兆)零+/gu, "$1").replace(/^零/u, "") || "零";
  const jiao = Number(decimalPart[0]);
  const fen = Number(decimalPart[1]);
  return `${result}元${jiao ? `${chineseDigits[jiao]}角` : ""}${fen ? `${chineseDigits[fen]}分` : jiao ? "" : "整"}`;
}
function ChineseAmount() {
  const [value, setValue] = useState(1234.56);
  const result = amountToChinese(value);
  return <div className="tool-workspace-grid"><div className="tool-panel"><NumberField id="amount" label="金额" value={value} step={0.01} onChange={setValue} /></div><Output label="中文大写" value={result} /></div>;
}

function CompoundCalculator() {
  const [principal, setPrincipal] = useState(10000);
  const [monthly, setMonthly] = useState(1000);
  const [annualRate, setAnnualRate] = useState(6);
  const [years, setYears] = useState(10);
  const months = years * 12;
  const future = principal * (1 + annualRate / 1200) ** months + monthly * (((1 + annualRate / 1200) ** months - 1) / (annualRate / 1200 || 1));
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="compound-principal" label="初始本金" value={principal} onChange={setPrincipal} /><NumberField id="compound-monthly" label="每月投入" value={monthly} onChange={setMonthly} /><NumberField id="compound-rate" label="年化收益率 %" value={annualRate} step={0.1} onChange={setAnnualRate} /><NumberField id="compound-years" label="年数" value={years} onChange={setYears} /></div></div><Output label="期末金额" value={`约 ¥${future.toLocaleString("zh-CN", { maximumFractionDigits: 2 })}，本金 ¥${(principal + monthly * months).toLocaleString("zh-CN")}，收益约 ¥${(future - principal - monthly * months).toLocaleString("zh-CN", { maximumFractionDigits: 2 })}`} /></div>;
}

function monthlyPayment(principal: number, annualRate: number, years: number) {
  const months = Math.max(1, years * 12);
  const rate = annualRate / 1200;
  return rate === 0 ? principal / months : principal * rate * (1 + rate) ** months / ((1 + rate) ** months - 1);
}
function LoanCalculator({ kind }: { kind: string }) {
  const [principal, setPrincipal] = useState(kind === "car-loan" ? 150000 : 1_000_000);
  const [rate, setRate] = useState(kind === "consumer-loan" ? 6.5 : 4.2);
  const [years, setYears] = useState(kind === "car-loan" ? 5 : 30);
  const payment = monthlyPayment(principal, rate, years);
  const total = payment * years * 12;
  const label = kind === "car-loan" ? "车贷" : kind === "consumer-loan" ? "消费贷" : kind === "loan-rate" ? "实际利率参考" : "房贷";
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id={`${kind}-principal`} label="贷款本金" value={principal} onChange={setPrincipal} /><NumberField id={`${kind}-rate`} label="年利率 %" value={rate} step={0.01} onChange={setRate} /><NumberField id={`${kind}-years`} label="期限（年）" value={years} onChange={setYears} /></div><p>这里使用等额本息公式，结果为估算值；实际合同以银行/机构账单为准。</p></div><Output label={`${label}测算`} value={`月供约 ¥${payment.toLocaleString("zh-CN", { maximumFractionDigits: 2 })}\n总还款约 ¥${total.toLocaleString("zh-CN", { maximumFractionDigits: 2 })}\n总利息约 ¥${(total - principal).toLocaleString("zh-CN", { maximumFractionDigits: 2 })}`} /></div>;
}

function FireCalculator() {
  const [assets, setAssets] = useState(500000);
  const [annualExpense, setAnnualExpense] = useState(120000);
  const [annualReturn, setAnnualReturn] = useState(5);
  const target = annualExpense / 0.04;
  const years = assets >= target ? 0 : annualReturn > 0 ? Math.log((target * annualReturn / 100 + annualExpense) / (assets * annualReturn / 100 + annualExpense)) / Math.log(1 + annualReturn / 100) : (target - assets) / annualExpense;
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="fire-assets" label="当前可投资资产" value={assets} onChange={setAssets} /><NumberField id="fire-expense" label="年支出" value={annualExpense} onChange={setAnnualExpense} /><NumberField id="fire-return" label="年化收益率 %" value={annualReturn} step={0.1} onChange={setAnnualReturn} /></div></div><Output label="FIRE 参考" value={`4% 法则目标资产：¥${target.toLocaleString("zh-CN")}\n按当前输入约需：${Number.isFinite(years) ? Math.max(0, years).toFixed(1) : "无法估算"} 年`} /></div>;
}

function DiscountCalculator() {
  const [price, setPrice] = useState(299);
  const [discount, setDiscount] = useState(85);
  const [threshold, setThreshold] = useState(300);
  const [reduction, setReduction] = useState(30);
  const afterDiscount = price * discount / 100;
  const final = afterDiscount >= threshold ? afterDiscount - reduction : afterDiscount;
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="discount-price" label="原价" value={price} onChange={setPrice} step={0.01} /><NumberField id="discount-rate" label="折扣 %" value={discount} onChange={setDiscount} step={0.1} /><NumberField id="discount-threshold" label="满减门槛" value={threshold} onChange={setThreshold} step={0.01} /><NumberField id="discount-reduction" label="满减金额" value={reduction} onChange={setReduction} step={0.01} /></div></div><Output label="到手价" value={`折后：¥${afterDiscount.toFixed(2)}\n满减后：¥${final.toFixed(2)}\n优惠合计：¥${(price - final).toFixed(2)}，等效折扣 ${(final / price * 100).toFixed(1)}%`} /></div>;
}

function AaSplit() {
  const [amount, setAmount] = useState(1000);
  const [people, setPeople] = useState(4);
  const each = people > 0 ? amount / people : 0;
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="aa-amount" label="总金额" value={amount} step={0.01} onChange={setAmount} /><NumberField id="aa-people" label="参与人数" value={people} onChange={setPeople} /></div></div><Output label="分账结果" value={`每人应付 ¥${each.toFixed(2)}\n${people} 人合计 ¥${(each * people).toFixed(2)}`} /></div>;
}

function VatSplit() {
  const [gross, setGross] = useState(113);
  const [rate, setRate] = useState(13);
  const net = gross / (1 + rate / 100);
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="vat-gross" label="含税价" value={gross} step={0.01} onChange={setGross} /><NumberField id="vat-rate" label="税率 %" value={rate} step={0.1} onChange={setRate} /></div></div><Output label="价税分离" value={`不含税价：¥${net.toFixed(2)}\n税额：¥${(gross - net).toFixed(2)}`} /></div>;
}

function MarginCalculator() {
  const [cost, setCost] = useState(60);
  const [price, setPrice] = useState(100);
  const gross = price ? (price - cost) / price * 100 : 0;
  const markup = cost ? (price - cost) / cost * 100 : 0;
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="margin-cost" label="成本" value={cost} step={0.01} onChange={setCost} /><NumberField id="margin-price" label="售价" value={price} step={0.01} onChange={setPrice} /></div></div><Output label="毛利结果" value={`毛利：¥${(price - cost).toFixed(2)}\n毛利率：${gross.toFixed(2)}%\n加价率：${markup.toFixed(2)}%`} /></div>;
}

function RoiCalculator() {
  const [spend, setSpend] = useState(10000);
  const [revenue, setRevenue] = useState(30000);
  const [margin, setMargin] = useState(40);
  const roas = spend ? revenue / spend : 0;
  const profit = revenue * margin / 100 - spend;
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="roi-spend" label="广告花费" value={spend} onChange={setSpend} /><NumberField id="roi-revenue" label="收入" value={revenue} onChange={setRevenue} /><NumberField id="roi-margin" label="毛利率 %" value={margin} onChange={setMargin} /></div></div><Output label="ROI/ROAS" value={`ROAS：${roas.toFixed(2)}x\n净利润：¥${profit.toFixed(2)}\n净 ROI：${spend ? (profit / spend * 100).toFixed(2) : "0.00"}%`} /></div>;
}

function JobWorth() {
  const [monthly, setMonthly] = useState(20000);
  const [commuteHours, setCommuteHours] = useState(2);
  const [workHours, setWorkHours] = useState(8);
  const hourly = monthly / (22 * (workHours + commuteHours));
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="job-monthly" label="月到手收入" value={monthly} onChange={setMonthly} /><NumberField id="job-commute" label="每日通勤小时" value={commuteHours} step={0.5} onChange={setCommuteHours} /><NumberField id="job-work" label="每日工作小时" value={workHours} step={0.5} onChange={setWorkHours} /></div></div><Output label="真实时薪" value={`含通勤的月有效时薪约 ¥${hourly.toFixed(2)}\n每年有效工作时间约 ${(22 * 12 * (workHours + commuteHours)).toFixed(0)} 小时`} /></div>;
}

function MaterialCalculator({ kind }: { kind: string }) {
  const [length, setLength] = useState(4);
  const [width, setWidth] = useState(3);
  const [waste, setWaste] = useState(8);
  const area = length * width;
  const purchase = area * (1 + waste / 100);
  const unit = kind === "paint-material-calc" ? "L（按 10㎡/L 估算）" : kind === "wallpaper-calc" ? "卷（按 5.3㎡/卷估算）" : "㎡";
  const amount = kind === "paint-material-calc" ? purchase / 10 : kind === "wallpaper-calc" ? purchase / 5.3 : purchase;
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id={`${kind}-length`} label="长度（m）" value={length} step={0.1} onChange={setLength} /><NumberField id={`${kind}-width`} label="宽度（m）" value={width} step={0.1} onChange={setWidth} /><NumberField id={`${kind}-waste`} label="损耗率 %" value={waste} step={1} onChange={setWaste} /></div><p>这里只按输入面积和损耗率估算，门窗、拼花、规格和实际覆盖率需按现场条件复核。</p></div><Output label="用量估算" value={`净面积：${area.toFixed(2)} ㎡\n建议采购：${amount.toFixed(2)} ${unit}`} /></div>;
}

function ShoeSize() {
  const [cm, setCm] = useState(25);
  const eu = Math.round((cm * 1.5) * 2) / 2;
  return <div className="tool-workspace-grid"><div className="tool-panel"><NumberField id="shoe-cm" label="脚长（cm）" value={cm} step={0.1} onChange={setCm} /></div><Output label="参考鞋码" value={`中国/欧码约 ${eu}\nJP ${cm.toFixed(1)}，US 男约 ${(cm - 18).toFixed(1)}（不同品牌存在差异）`} /></div>;
}

function ClothingSize() {
  const [height, setHeight] = useState(175);
  const [chest, setChest] = useState(96);
  const size = chest < 88 ? "S" : chest < 96 ? "M" : chest < 104 ? "L" : chest < 112 ? "XL" : "XXL";
  return <div className="tool-workspace-grid"><div className="tool-panel"><div className="field-grid"><NumberField id="clothing-height" label="身高（cm）" value={height} onChange={setHeight} /><NumberField id="clothing-chest" label="胸围（cm）" value={chest} onChange={setChest} /></div></div><Output label="参考尺码" value={`国际码：${size}\n国标身高体型参考：${height}/ ${Math.round(chest / 2)}A\n建议结合品牌尺码表试穿。`} /></div>;
}
