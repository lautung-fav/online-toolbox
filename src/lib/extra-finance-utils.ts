export const FINANCE_ESTIMATE_NOTICE = "本工具仅在浏览器内按静态快照或用户输入估算，不构成投资、税务、法律或信贷建议。";
export const CURRENCY_SNAPSHOT_DATE = "2026-08-09";

/** CNY per 1 unit; illustrative local snapshot, not a live quote. */
export const CURRENCY_RATES_CNY = {
  CNY: 1,
  USD: 7.2,
  EUR: 7.8,
  GBP: 9.1,
  JPY: 0.05,
  HKD: 0.92,
  SGD: 5.35,
  AUD: 4.7,
  CAD: 5.25,
  CHF: 8.1,
  KRW: 0.0053,
  INR: 0.086,
  THB: 0.21,
  KWD: 23.4,
} as const;

export type CurrencyCode = keyof typeof CURRENCY_RATES_CNY;

const finite = (value: number, fallback = 0) => Number.isFinite(value) ? value : fallback;
const nonNegative = (value: number) => Math.max(0, finite(value));
const round = (value: number, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export interface MortgagePrepaymentInput {
  balance: number;
  annualRate: number;
  remainingYears: number;
  prepayment: number;
}

export interface MortgagePrepaymentResult {
  remainingPrincipal: number;
  monthlyPayment: number;
  remainingInterest: number;
  interestSaved: number;
  estimatedAfterPrepaymentInterest: number;
}

function amortizedPayment(principal: number, annualRate: number, months: number): number {
  const p = nonNegative(principal);
  const n = Math.max(1, Math.round(nonNegative(months)));
  const monthlyRate = nonNegative(annualRate) / 1200;
  if (monthlyRate === 0) return p / n;
  const factor = (1 + monthlyRate) ** n;
  return p * monthlyRate * factor / (factor - 1);
}

export function calculateMortgagePrepayment(input: MortgagePrepaymentInput): MortgagePrepaymentResult {
  const balance = nonNegative(input.balance);
  const prepayment = Math.min(balance, nonNegative(input.prepayment));
  const months = Math.max(1, Math.round(nonNegative(input.remainingYears) * 12));
  const monthlyPayment = amortizedPayment(balance, input.annualRate, months);
  const remainingInterest = Math.max(0, monthlyPayment * months - balance);
  const afterPrincipal = balance - prepayment;
  const afterPayment = amortizedPayment(afterPrincipal, input.annualRate, months);
  const estimatedAfterPrepaymentInterest = Math.max(0, afterPayment * months - afterPrincipal);
  return {
    remainingPrincipal: round(afterPrincipal),
    monthlyPayment: round(monthlyPayment),
    remainingInterest: round(remainingInterest),
    interestSaved: round(remainingInterest - estimatedAfterPrepaymentInterest),
    estimatedAfterPrepaymentInterest: round(estimatedAfterPrepaymentInterest),
  };
}

export interface RentVsBuyInput {
  homePrice: number;
  downPayment: number;
  annualRent: number;
  years: number;
  annualHomeGrowth: number;
  annualRentGrowth: number;
  mortgageRate: number;
}

export interface RentVsBuyResult {
  rentCost: number;
  buyEquity: number;
  buyCashCost: number;
  opportunityCost: number;
  recommendation: "rent" | "buy" | "close";
}

export function calculateRentVsBuy(input: RentVsBuyInput): RentVsBuyResult {
  const years = Math.max(0, finite(input.years));
  const price = nonNegative(input.homePrice);
  const downPayment = Math.min(price, nonNegative(input.downPayment));
  const annualRent = nonNegative(input.annualRent);
  const rentGrowth = finite(input.annualRentGrowth) / 100;
  const homeGrowth = finite(input.annualHomeGrowth) / 100;
  const rentCost = years === 0 ? 0 : rentGrowth === 0 ? annualRent * years : annualRent * ((1 + rentGrowth) ** years - 1) / rentGrowth;
  const futureHomeValue = price * (1 + homeGrowth) ** years;
  const loan = Math.max(0, price - downPayment);
  const mortgageInterest = loan * Math.max(0, finite(input.mortgageRate)) / 100 * years;
  const buyCashCost = downPayment + mortgageInterest;
  const opportunityCost = downPayment * Math.max(0, finite(input.mortgageRate)) / 100 * years;
  const buyEquity = Math.max(0, futureHomeValue - loan);
  const advantage = buyEquity - buyCashCost - opportunityCost + rentCost;
  return {
    rentCost: round(rentCost),
    buyEquity: round(buyEquity),
    buyCashCost: round(buyCashCost),
    opportunityCost: round(opportunityCost),
    recommendation: advantage > 10_000 ? "buy" : advantage < -10_000 ? "rent" : "close",
  };
}

export interface LyingFlatInput { assets: number; monthlyExpense: number; annualReturn: number; annualInflation: number }
export interface LyingFlatResult { months: number; years: number; depleted: boolean; endingBalance: number }

export function calculateLyingFlat(input: LyingFlatInput): LyingFlatResult {
  let balance = nonNegative(input.assets);
  const monthlyExpense = nonNegative(input.monthlyExpense);
  const monthlyReturn = finite(input.annualReturn) / 1200;
  const monthlyInflation = finite(input.annualInflation) / 1200;
  if (monthlyExpense === 0) return { months: 0, years: 0, depleted: false, endingBalance: round(balance) };
  let months = 0;
  while (balance >= monthlyExpense && months < 1200) {
    balance = balance * (1 + monthlyReturn) - monthlyExpense * (1 + monthlyInflation) ** months;
    months += 1;
  }
  return { months, years: round(months / 12, 1), depleted: balance < 0, endingBalance: round(Math.max(0, balance)) };
}

export interface TaxInput { annualIncome: number; annualSocialInsurance: number; annualSpecialDeductions: number; annualSpecialAdditionalDeductions: number }
export interface TaxResult { taxableIncome: number; tax: number; effectiveRate: number; bracket: string }

export function calculateTax(input: TaxInput): TaxResult {
  const taxableIncome = Math.max(0, nonNegative(input.annualIncome) - nonNegative(input.annualSocialInsurance) - 60_000 - nonNegative(input.annualSpecialDeductions) - nonNegative(input.annualSpecialAdditionalDeductions));
  const brackets: Array<[number, number, number, string]> = [
    [36_000, 0.03, 0, "3%"], [144_000, 0.1, 2_520, "10%"], [300_000, 0.2, 16_920, "20%"], [420_000, 0.25, 31_920, "25%"], [660_000, 0.3, 52_920, "30%"], [960_000, 0.35, 85_920, "35%"], [Number.POSITIVE_INFINITY, 0.45, 181_920, "45%"],
  ];
  const bracket = brackets.find(([limit]) => taxableIncome <= limit) ?? brackets[brackets.length - 1];
  const tax = Math.max(0, round(taxableIncome * bracket[1] - bracket[2]));
  return { taxableIncome: round(taxableIncome), tax, effectiveRate: taxableIncome ? round(tax / taxableIncome * 100, 2) : 0, bracket: bracket[3] };
}

export interface SiFundInput { salary: number; socialBase: number; fundBase: number; employeeSocialRate: number; employerSocialRate: number; employeeFundRate: number; employerFundRate: number }
export interface SiFundResult { employeeSocial: number; employerSocial: number; employeeFund: number; employerFund: number; employeeTotal: number; employerTotal: number }

export function calculateSiFund(input: SiFundInput): SiFundResult {
  const salary = nonNegative(input.salary);
  const socialBase = nonNegative(input.socialBase) || salary;
  const fundBase = nonNegative(input.fundBase) || salary;
  const employeeSocial = round(socialBase * nonNegative(input.employeeSocialRate));
  const employerSocial = round(socialBase * nonNegative(input.employerSocialRate));
  const employeeFund = round(fundBase * nonNegative(input.employeeFundRate));
  const employerFund = round(fundBase * nonNegative(input.employerFundRate));
  return { employeeSocial, employerSocial, employeeFund, employerFund, employeeTotal: round(employeeSocial + employeeFund), employerTotal: round(employerSocial + employerFund) };
}

export interface RetirementInput { currentAge: number; retireAge: number; currentAssets: number; monthlyContribution: number; annualReturn: number; monthlyRetirementExpense: number; retirementYears: number; annualInflation: number }
export interface RetirementResult { savingYears: number; retirementAssets: number; requiredAssets: number; surplus: number; ready: boolean }

export function calculateRetirement(input: RetirementInput): RetirementResult {
  const savingYears = Math.max(0, finite(input.retireAge) - finite(input.currentAge));
  const months = Math.round(savingYears * 12);
  const monthlyReturn = finite(input.annualReturn) / 1200;
  const start = nonNegative(input.currentAssets);
  const contribution = nonNegative(input.monthlyContribution);
  const retirementAssets = monthlyReturn === 0 ? start + contribution * months : start * (1 + monthlyReturn) ** months + contribution * ((1 + monthlyReturn) ** months - 1) / monthlyReturn;
  const expense = nonNegative(input.monthlyRetirementExpense);
  const inflatedMonthly = expense * (1 + finite(input.annualInflation) / 100) ** savingYears;
  const requiredAssets = inflatedMonthly * 12 * Math.max(0, finite(input.retirementYears));
  return { savingYears, retirementAssets: round(retirementAssets), requiredAssets: round(requiredAssets), surplus: round(retirementAssets - requiredAssets), ready: retirementAssets >= requiredAssets };
}

export interface SeveranceInput { monthlySalary: number; yearsWorked: number; averageMonthlySalaryCap?: number; capMultiple?: number }
export function calculateSeverance(input: SeveranceInput) {
  const yearsCounted = Math.max(0, finite(input.yearsWorked));
  const salary = nonNegative(input.monthlySalary);
  const cap = input.averageMonthlySalaryCap && input.capMultiple ? Math.min(salary, nonNegative(input.averageMonthlySalaryCap) * nonNegative(input.capMultiple)) : salary;
  return { yearsCounted: round(yearsCounted, 1), payment: round(yearsCounted * cap), cappedSalary: round(cap) };
}

export function calculateCurrencyConversion(amount: number, from: CurrencyCode, to: CurrencyCode) {
  const cny = finite(amount) * CURRENCY_RATES_CNY[from];
  return { amount: round(cny / CURRENCY_RATES_CNY[to], 6), from, to, snapshotDate: CURRENCY_SNAPSHOT_DATE };
}

export function rankCurrencies(base: CurrencyCode = "CNY") {
  return (Object.keys(CURRENCY_RATES_CNY) as CurrencyCode[]).map((code) => ({ code, rate: round(CURRENCY_RATES_CNY[code] / CURRENCY_RATES_CNY[base], 6) })).sort((a, b) => b.rate - a.rate);
}

export interface TravelPriceScaleInput { baseDailyBudget: number; days: number; destinationIndex: number; transport: number; contingencyRate: number }
export function calculateTravelPriceScale(input: TravelPriceScaleInput) {
  const subtotal = nonNegative(input.baseDailyBudget) * nonNegative(input.days) * Math.max(0, finite(input.destinationIndex)) + nonNegative(input.transport);
  return { subtotal: round(subtotal), contingency: round(subtotal * nonNegative(input.contingencyRate) / 100), total: round(subtotal * (1 + nonNegative(input.contingencyRate) / 100)) };
}

export function calculateAssetLevel(netAssets: number, age: number) {
  const value = nonNegative(netAssets);
  const level = value < 500_000 ? "起步积累" : value < 3_000_000 ? "稳健起步" : value < 10_000_000 ? "财务进阶" : "高净值参考";
  return { level, netAssets: round(value), age: Math.max(0, Math.round(age)) } as const;
}

export function calculateAssetLiability(input: { assets: number; liabilities: number }) {
  const assets = nonNegative(input.assets);
  const liabilities = Math.min(assets, nonNegative(input.liabilities));
  return { assets: round(assets), liabilities: round(liabilities), netAssets: round(assets - liabilities), debtToAsset: assets ? round(liabilities / assets * 100) : 0, netAssetRatio: assets ? round((assets - liabilities) / assets * 100) : 0 };
}

export function calculatePurchasingPower(input: { historicalAmount: number; historicalIndex: number; currentIndex: number }) {
  const historicalIndex = nonNegative(input.historicalIndex);
  const currentIndex = nonNegative(input.currentIndex);
  const currentAmount = historicalIndex ? nonNegative(input.historicalAmount) * currentIndex / historicalIndex : 0;
  return { currentAmount: round(currentAmount), ratio: historicalIndex ? round(currentIndex / historicalIndex, 4) : 0 };
}

export function calculateIpoQuota(input: { shMarketValue: number; szMarketValue: number; board: string; quotaPerTenThousand: number }) {
  const lots = (value: number) => Math.floor(nonNegative(value) / 10_000 * nonNegative(input.quotaPerTenThousand));
  const shLots = lots(input.shMarketValue);
  const szLots = lots(input.szMarketValue);
  return { shLots, szLots, totalLots: shLots + szLots };
}

export function calculateIpoWinCheck(input: { lots: number; winningLots: number; validLots: number }) {
  const lots = Math.floor(nonNegative(input.lots));
  const perLot = input.validLots > 0 ? Math.min(1, nonNegative(input.winningLots) / input.validLots) : 0;
  const probability = (1 - (1 - perLot) ** lots) * 100;
  return { probability: round(probability, 4), expectedWins: round(lots * perLot, 4), perLotProbability: round(perLot * 100, 4) };
}

export function calculateAverageDown(input: { currentShares: number; currentPrice: number; additionalShares: number; additionalPrice: number }) {
  const currentShares = nonNegative(input.currentShares);
  const additionalShares = nonNegative(input.additionalShares);
  const totalShares = currentShares + additionalShares;
  const totalCost = currentShares * nonNegative(input.currentPrice) + additionalShares * nonNegative(input.additionalPrice);
  return { totalShares: round(totalShares), totalCost: round(totalCost), averagePrice: totalShares ? round(totalCost / totalShares, 4) : 0 };
}

export function calculateShopPayback(input: { initialInvestment: number; monthlyRevenue: number; monthlyCost: number; monthlyFixedCost: number }) {
  const monthlyProfit = nonNegative(input.monthlyRevenue) - nonNegative(input.monthlyCost) - nonNegative(input.monthlyFixedCost);
  return { monthlyProfit: round(monthlyProfit), paybackMonths: monthlyProfit > 0 ? round(nonNegative(input.initialInvestment) / monthlyProfit, 1) : null, annualProfit: round(monthlyProfit * 12) };
}

export function calculateSurtax(input: { taxableAmount: number; cityRate: number; educationRate: number; localEducationRate: number }) {
  const taxableAmount = nonNegative(input.taxableAmount);
  const city = taxableAmount * nonNegative(input.cityRate);
  const education = taxableAmount * nonNegative(input.educationRate);
  const localEducation = taxableAmount * nonNegative(input.localEducationRate);
  return { city: round(city), education: round(education), localEducation: round(localEducation), total: round(city + education + localEducation) };
}

export function calculateHouseTax(input: { assessedValue: number; taxRate: number; exemption: number }) {
  const taxableValue = Math.max(0, nonNegative(input.assessedValue) - nonNegative(input.exemption));
  return { taxableValue: round(taxableValue), tax: round(taxableValue * nonNegative(input.taxRate)) };
}
