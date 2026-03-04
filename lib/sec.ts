type RawFact = {
  end?: string;
  fy?: number;
  fp?: string;
  form?: string;
  filed?: string;
  val?: number;
  frame?: string;
};

export type PeriodRow = {
  periodLabel: string;
  revenue: number | null;
  operatingIncome: number | null;
  ebitda: number | null;
  yoyRevenueGrowth: number | null;
  operatingMargin: number | null;
  ebitdaMargin: number | null;
};

export type FinancialResponse = {
  ticker: string;
  cik: string;
  companyName: string;
  quarters: PeriodRow[];
  years: PeriodRow[];
};

type SeriesMap = Record<string, number>;

const REVENUE_TAGS = [
  "Revenues",
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "SalesRevenueNet"
];

const OPERATING_INCOME_TAGS = ["OperatingIncomeLoss"];

const EBITDA_TAGS = [
  "EarningsBeforeInterestTaxesDepreciationAndAmortization",
  "AdjustedEarningsBeforeInterestTaxesDepreciationAndAmortization"
];

const DA_TAGS = [
  "DepreciationDepletionAndAmortization",
  "DepreciationAmortizationAndAccretionNet",
  "DepreciationAndAmortization"
];

const QUARTERS = ["Q1", "Q2", "Q3", "Q4"] as const;
const QUARTER_ORDER: Record<string, number> = { Q1: 1, Q2: 2, Q3: 3, Q4: 4 };
const FORM_OK = new Set(["10-Q", "10-K", "10-Q/A", "10-K/A"]);

function secHeaders() {
  return {
    "User-Agent":
      process.env.SEC_API_USER_AGENT ?? "CatRockCaseDashboard/1.0 (contact: example@example.com)",
    Accept: "application/json"
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: secHeaders(), next: { revalidate: 3600 } });
  if (!res.ok) {
    throw new Error(`SEC request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

function normalizeCik(raw: string | number): string {
  const value = String(raw).replace(/\D/g, "");
  return value.padStart(10, "0");
}

function buildQuarterKey(fy: number, fp: string): string {
  return `${fy}-${fp}`;
}

function ymd(date: string | undefined): number {
  if (!date) return 0;
  return Number(date.replaceAll("-", ""));
}

function getUsdFacts(facts: unknown, tag: string): RawFact[] {
  const node = (facts as Record<string, unknown>)?.["us-gaap"] as Record<string, unknown> | undefined;
  const tagNode = node?.[tag] as Record<string, unknown> | undefined;
  const units = tagNode?.units as Record<string, unknown> | undefined;
  const usd = units?.USD as unknown[] | undefined;
  return Array.isArray(usd) ? (usd as RawFact[]) : [];
}

function pickBestByQuarter(facts: unknown, tags: string[]): SeriesMap {
  const results: SeriesMap = {};
  const filedByKey: Record<string, string> = {};
  for (const tag of tags) {
    const entries = getUsdFacts(facts, tag);
    for (const item of entries) {
      if (
        typeof item.val !== "number" ||
        typeof item.fy !== "number" ||
        !item.fp ||
        !QUARTERS.includes(item.fp as (typeof QUARTERS)[number]) ||
        !item.form ||
        !FORM_OK.has(item.form)
      ) {
        continue;
      }

      const key = buildQuarterKey(item.fy, item.fp);
      const incomingDate = ymd(item.filed);
      const existingDate = ymd(filedByKey[key]);
      if (!(key in results) || incomingDate >= existingDate) {
        results[key] = item.val;
        filedByKey[key] = item.filed ?? "";
      }
    }
  }
  return results;
}

function pickBestByYear(facts: unknown, tags: string[]): SeriesMap {
  const results: SeriesMap = {};
  const filedByKey: Record<string, string> = {};
  for (const tag of tags) {
    const entries = getUsdFacts(facts, tag);
    for (const item of entries) {
      if (
        typeof item.val !== "number" ||
        typeof item.fy !== "number" ||
        item.fp !== "FY" ||
        !item.form ||
        !FORM_OK.has(item.form)
      ) {
        continue;
      }
      const key = String(item.fy);
      const incomingDate = ymd(item.filed);
      const existingDate = ymd(filedByKey[key]);
      if (!(key in results) || incomingDate >= existingDate) {
        results[key] = item.val;
        filedByKey[key] = item.filed ?? "";
      }
    }
  }
  return results;
}

function toRowsQuarterly(
  revenue: SeriesMap,
  operatingIncome: SeriesMap,
  ebitdaReported: SeriesMap,
  da: SeriesMap
): PeriodRow[] {
  const keys = new Set<string>([
    ...Object.keys(revenue),
    ...Object.keys(operatingIncome),
    ...Object.keys(ebitdaReported),
    ...Object.keys(da)
  ]);

  const sorted = [...keys].sort((a, b) => {
    const [fyA, fpA] = a.split("-");
    const [fyB, fpB] = b.split("-");
    const fyCmp = Number(fyB) - Number(fyA);
    if (fyCmp !== 0) return fyCmp;
    return QUARTER_ORDER[fpB] - QUARTER_ORDER[fpA];
  });

  return sorted.slice(0, 8).map((key) => {
    const [fy, fp] = key.split("-");
    const rev = revenue[key] ?? null;
    const op = operatingIncome[key] ?? null;
    const ebitda = ebitdaReported[key] ?? (op !== null && da[key] !== undefined ? op + da[key] : null);
    const prevKey = buildQuarterKey(Number(fy) - 1, fp);
    const prevRev = revenue[prevKey];
    const yoy = rev !== null && typeof prevRev === "number" && prevRev !== 0 ? (rev - prevRev) / prevRev : null;

    return {
      periodLabel: `${fy} ${fp}`,
      revenue: rev,
      operatingIncome: op,
      ebitda,
      yoyRevenueGrowth: yoy,
      operatingMargin: rev && op !== null ? op / rev : null,
      ebitdaMargin: rev && ebitda !== null ? ebitda / rev : null
    };
  });
}

function toRowsYearly(
  revenue: SeriesMap,
  operatingIncome: SeriesMap,
  ebitdaReported: SeriesMap,
  da: SeriesMap
): PeriodRow[] {
  const keys = new Set<string>([
    ...Object.keys(revenue),
    ...Object.keys(operatingIncome),
    ...Object.keys(ebitdaReported),
    ...Object.keys(da)
  ]);

  const sorted = [...keys].sort((a, b) => Number(b) - Number(a));

  return sorted.slice(0, 3).map((key) => {
    const rev = revenue[key] ?? null;
    const op = operatingIncome[key] ?? null;
    const ebitda = ebitdaReported[key] ?? (op !== null && da[key] !== undefined ? op + da[key] : null);
    const prevYear = String(Number(key) - 1);
    const prevRev = revenue[prevYear];
    const yoy = rev !== null && typeof prevRev === "number" && prevRev !== 0 ? (rev - prevRev) / prevRev : null;

    return {
      periodLabel: key,
      revenue: rev,
      operatingIncome: op,
      ebitda,
      yoyRevenueGrowth: yoy,
      operatingMargin: rev && op !== null ? op / rev : null,
      ebitdaMargin: rev && ebitda !== null ? ebitda / rev : null
    };
  });
}

export async function buildFinancialsByTicker(tickerInput: string): Promise<FinancialResponse> {
  const queryRaw = tickerInput.trim();
  const queryUpper = queryRaw.toUpperCase();
  if (!queryRaw) throw new Error("Ticker or company name is required.");

  const mapping = await fetchJson<Record<string, { cik_str: number; ticker: string; title: string }>>(
    "https://www.sec.gov/files/company_tickers.json"
  );

  const records = Object.values(mapping);
  const record =
    records.find((item) => item.ticker.toUpperCase() === queryUpper) ??
    records.find((item) => item.title.toUpperCase() === queryUpper) ??
    records.find((item) => item.title.toUpperCase().startsWith(queryUpper)) ??
    records.find((item) => item.title.toUpperCase().includes(queryUpper));

  if (!record) throw new Error(`No SEC company found for "${queryRaw}".`);

  const ticker = record.ticker.toUpperCase();

  const cik = normalizeCik(record.cik_str);
  const facts = await fetchJson<{ facts?: unknown }>(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`);
  if (!facts.facts) throw new Error(`No financial facts available for ${ticker}.`);

  const qRevenue = pickBestByQuarter(facts.facts, REVENUE_TAGS);
  const qOp = pickBestByQuarter(facts.facts, OPERATING_INCOME_TAGS);
  const qEbitda = pickBestByQuarter(facts.facts, EBITDA_TAGS);
  const qDa = pickBestByQuarter(facts.facts, DA_TAGS);

  const yRevenue = pickBestByYear(facts.facts, REVENUE_TAGS);
  const yOp = pickBestByYear(facts.facts, OPERATING_INCOME_TAGS);
  const yEbitda = pickBestByYear(facts.facts, EBITDA_TAGS);
  const yDa = pickBestByYear(facts.facts, DA_TAGS);

  return {
    ticker,
    cik,
    companyName: record.title,
    quarters: toRowsQuarterly(qRevenue, qOp, qEbitda, qDa),
    years: toRowsYearly(yRevenue, yOp, yEbitda, yDa)
  };
}
