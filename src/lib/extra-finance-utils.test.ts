import { describe, expect, it } from "vitest";
import {
  calculateAssetLiability,
  calculateAssetLevel,
  calculateAverageDown,
  calculateCurrencyConversion,
  calculateHouseTax,
  calculateIpoQuota,
  calculateIpoWinCheck,
  calculateMortgagePrepayment,
  calculatePurchasingPower,
  calculateRentVsBuy,
  calculateRetirement,
  calculateSeverance,
  calculateShopPayback,
  calculateSiFund,
  calculateSurtax,
  calculateTax,
  calculateTravelPriceScale,
  calculateLyingFlat,
  CURRENCY_SNAPSHOT_DATE,
  CURRENCY_RATES_CNY,
  rankCurrencies,
} from "./extra-finance-utils";

describe("extra finance pure utilities", () => {
  it("compares mortgage prepayment with a zero-rate-safe estimate", () => {
    expect(calculateMortgagePrepayment({ balance: 1_000_000, annualRate: 4.2, remainingYears: 20, prepayment: 100_000 })).toMatchObject({
      remainingInterest: expect.closeTo(479_770, -2),
      interestSaved: expect.closeTo(47_977, -2),
      remainingPrincipal: 900_000,
    });
    expect(calculateMortgagePrepayment({ balance: 100, annualRate: 0, remainingYears: 1, prepayment: 20 }).interestSaved).toBe(0);
  });

  it("compares rent and buy on a transparent total-cost basis", () => {
    expect(calculateRentVsBuy({ homePrice: 2_000_000, downPayment: 600_000, annualRent: 60_000, years: 10, annualHomeGrowth: 0, annualRentGrowth: 0, mortgageRate: 0 })).toMatchObject({
      rentCost: 600_000,
      buyEquity: 600_000,
      recommendation: "buy",
    });
  });

  it("estimates a lying-flat runway from assets and spending", () => {
    expect(calculateLyingFlat({ assets: 1_200_000, monthlyExpense: 10_000, annualReturn: 0, annualInflation: 0 }).months).toBe(120);
    expect(calculateLyingFlat({ assets: 0, monthlyExpense: 10_000, annualReturn: 5, annualInflation: 3 }).months).toBe(0);
  });

  it("calculates tax with an explicit annual comprehensive-income approximation", () => {
    expect(calculateTax({ annualIncome: 240_000, annualSocialInsurance: 24_000, annualSpecialDeductions: 0, annualSpecialAdditionalDeductions: 0 }).tax).toBe(14_280);
    expect(calculateTax({ annualIncome: 60_000, annualSocialInsurance: 0, annualSpecialDeductions: 0, annualSpecialAdditionalDeductions: 0 }).tax).toBe(0);
  });

  it("calculates employee and employer social-insurance contributions", () => {
    expect(calculateSiFund({ salary: 10_000, socialBase: 10_000, fundBase: 10_000, employeeSocialRate: 0.105, employerSocialRate: 0.27, employeeFundRate: 0.07, employerFundRate: 0.07 })).toEqual({
      employeeSocial: 1_050,
      employerSocial: 2_700,
      employeeFund: 700,
      employerFund: 700,
      employeeTotal: 1_750,
      employerTotal: 3_400,
    });
  });

  it("projects retirement assets and reports the gap", () => {
    expect(calculateRetirement({ currentAge: 30, retireAge: 60, currentAssets: 0, monthlyContribution: 10_000, annualReturn: 0, monthlyRetirementExpense: 10_000, retirementYears: 20, annualInflation: 0 })).toMatchObject({
      retirementAssets: 3_600_000,
      requiredAssets: 2_400_000,
      surplus: 1_200_000,
    });
  });

  it("calculates statutory-style severance and caps when requested", () => {
    expect(calculateSeverance({ monthlySalary: 20_000, yearsWorked: 3.5, averageMonthlySalaryCap: 15_000, capMultiple: 3 })).toEqual({ yearsCounted: 3.5, payment: 70_000, cappedSalary: 20_000 });
  });

  it("uses a labeled local currency snapshot and ranks currencies", () => {
    expect(CURRENCY_SNAPSHOT_DATE).toMatch(/^2026-/u);
    expect(calculateCurrencyConversion(100, "USD", "CNY").amount).toBe(CURRENCY_RATES_CNY.USD * 100);
    expect(rankCurrencies("CNY")[0].code).toBe("KWD");
  });

  it("estimates travel price scale from a local baseline", () => {
    expect(calculateTravelPriceScale({ baseDailyBudget: 500, days: 4, destinationIndex: 1.2, transport: 1_000, contingencyRate: 10 })).toMatchObject({
      subtotal: 3_400,
      total: 3_740,
    });
  });

  it("classifies assets and calculates balance-sheet ratios", () => {
    expect(calculateAssetLevel(1_000_000, 30)).toMatchObject({ level: "稳健起步" });
    expect(calculateAssetLiability({ assets: 1_000_000, liabilities: 400_000 })).toMatchObject({ netAssets: 600_000, debtToAsset: 40, netAssetRatio: 60 });
  });

  it("converts purchasing power from an input historical price index", () => {
    expect(calculatePurchasingPower({ historicalAmount: 10, historicalIndex: 20, currentIndex: 100 }).currentAmount).toBe(50);
  });

  it("estimates IPO quota and lottery probability", () => {
    expect(calculateIpoQuota({ shMarketValue: 200_000, szMarketValue: 100_000, board: "main", quotaPerTenThousand: 1 })).toEqual({ shLots: 20, szLots: 10, totalLots: 30 });
    expect(calculateIpoWinCheck({ lots: 10, winningLots: 100, validLots: 10_000 })).toMatchObject({ probability: 9.5618, expectedWins: 0.1 });
  });

  it("calculates average-down, shop payback, surtax, and house tax", () => {
    expect(calculateAverageDown({ currentShares: 100, currentPrice: 10, additionalShares: 100, additionalPrice: 6 })).toEqual({ totalShares: 200, totalCost: 1_600, averagePrice: 8 });
    expect(calculateShopPayback({ initialInvestment: 300_000, monthlyRevenue: 100_000, monthlyCost: 70_000, monthlyFixedCost: 10_000 })).toMatchObject({ monthlyProfit: 20_000, paybackMonths: 15 });
    expect(calculateSurtax({ taxableAmount: 100_000, cityRate: 0.07, educationRate: 0.03, localEducationRate: 0.02 }).total).toBe(12_000);
    expect(calculateHouseTax({ assessedValue: 2_000_000, taxRate: 0.01, exemption: 600_000 }).tax).toBe(14_000);
  });
});
