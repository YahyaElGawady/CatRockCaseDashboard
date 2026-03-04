"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import type { FinancialResponse, PeriodRow } from "@/lib/sec";

type TickerSuggestion = {
  ticker: string;
  title: string;
};

type DashboardTab = "single" | "compare";

function money(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "N/A";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  return `$${value.toLocaleString()}`;
}

function pct(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "N/A";
  return `${(value * 100).toFixed(1)}%`;
}

function deltaClass(value: number | null): string {
  if (value === null) return "muted";
  return value >= 0 ? "value-up" : "value-down";
}

function rowsForExport(rows: PeriodRow[], periodType: "Quarterly" | "Annual", ticker: string) {
  return rows.map((row) => ({
    Ticker: ticker,
    View: periodType,
    Period: row.periodLabel,
    Revenue: row.revenue,
    OperatingIncome: row.operatingIncome,
    EBITDA: row.ebitda,
    YoYRevenueGrowthPct: row.yoyRevenueGrowth !== null ? Number((row.yoyRevenueGrowth * 100).toFixed(2)) : null,
    OperatingMarginPct: row.operatingMargin !== null ? Number((row.operatingMargin * 100).toFixed(2)) : null,
    EBITDA_MarginPct: row.ebitdaMargin !== null ? Number((row.ebitdaMargin * 100).toFixed(2)) : null
  }));
}

function csvEscape(value: string | number | null): string {
  if (value === null) return "";
  const text = String(value);
  if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
    return `"${text.replaceAll("\"", "\"\"")}"`;
  }
  return text;
}

function downloadCsv(filename: string, rows: Array<Record<string, string | number | null>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const body = rows
    .map((row) => headers.map((header) => csvEscape(row[header] ?? null)).join(","))
    .join("\n");
  const csv = `${headers.join(",")}\n${body}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportSingleCsv(data: FinancialResponse) {
  const rows = [...rowsForExport(data.quarters, "Quarterly", data.ticker), ...rowsForExport(data.years, "Annual", data.ticker)];
  downloadCsv(`${data.ticker}_financials.csv`, rows);
}

function exportCompareCsv(left: FinancialResponse, right: FinancialResponse) {
  const rows = [
    ...rowsForExport(left.quarters, "Quarterly", left.ticker),
    ...rowsForExport(left.years, "Annual", left.ticker),
    ...rowsForExport(right.quarters, "Quarterly", right.ticker),
    ...rowsForExport(right.years, "Annual", right.ticker)
  ];
  downloadCsv(`${left.ticker}_vs_${right.ticker}.csv`, rows);
}

function exportSingleExcel(data: FinancialResponse) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rowsForExport(data.quarters, "Quarterly", data.ticker)), "Quarters");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rowsForExport(data.years, "Annual", data.ticker)), "Years");
  XLSX.writeFile(workbook, `${data.ticker}_financials.xlsx`);
}

function exportCompareExcel(left: FinancialResponse, right: FinancialResponse) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(rowsForExport(left.quarters, "Quarterly", left.ticker)),
    `${left.ticker}_Q`.slice(0, 31)
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(rowsForExport(left.years, "Annual", left.ticker)),
    `${left.ticker}_Y`.slice(0, 31)
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(rowsForExport(right.quarters, "Quarterly", right.ticker)),
    `${right.ticker}_Q`.slice(0, 31)
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(rowsForExport(right.years, "Annual", right.ticker)),
    `${right.ticker}_Y`.slice(0, 31)
  );
  XLSX.writeFile(workbook, `${left.ticker}_vs_${right.ticker}.xlsx`);
}

async function fetchFinancial(query: string): Promise<FinancialResponse> {
  const res = await fetch(`/api/financials?ticker=${encodeURIComponent(query)}`);
  const payload = (await res.json()) as FinancialResponse | { error: string };
  if (!res.ok || "error" in payload) {
    throw new Error("error" in payload ? payload.error : "Request failed.");
  }
  return payload;
}

function PanelTable({ title, rows }: { title: string; rows: PeriodRow[] }) {
  return (
    <div className="card p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-display text-lg tracking-tight">{title}</h3>
        <span className="muted text-xs uppercase tracking-[0.12em]">SEC EDGAR</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Period</th>
              <th>Revenue</th>
              <th>Op. Income</th>
              <th>EBITDA</th>
              <th>Y/Y Rev</th>
              <th>Op Margin</th>
              <th>EBITDA Margin</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.periodLabel}>
                <td className="font-semibold">{row.periodLabel}</td>
                <td>{money(row.revenue)}</td>
                <td>{money(row.operatingIncome)}</td>
                <td>{money(row.ebitda)}</td>
                <td className={deltaClass(row.yoyRevenueGrowth)}>{pct(row.yoyRevenueGrowth)}</td>
                <td>{pct(row.operatingMargin)}</td>
                <td>{pct(row.ebitdaMargin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TrendChart({ title, rows }: { title: string; rows: PeriodRow[] }) {
  const chartData = rows
    .slice()
    .reverse()
    .map((row) => ({
      period: row.periodLabel,
      revenue: row.revenue ? row.revenue / 1_000_000_000 : null,
      operatingIncome: row.operatingIncome ? row.operatingIncome / 1_000_000_000 : null,
      ebitda: row.ebitda ? row.ebitda / 1_000_000_000 : null
    }));

  const hasAnySeriesData = chartData.some(
    (point) => point.revenue !== null || point.operatingIncome !== null || point.ebitda !== null
  );

  return (
    <div className="card p-5 sm:p-6">
      <h3 className="mb-4 font-display text-lg tracking-tight">{title}</h3>
      <div className="h-[250px] w-full">
        {hasAnySeriesData ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis dataKey="period" tick={{ fontSize: 11, fill: "var(--muted)" }} />
              <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} />
              <Tooltip
                formatter={(value: number) => [`${value?.toFixed(2)}B`, ""]}
                contentStyle={{ borderRadius: 12, border: "1px solid var(--line)", background: "var(--card)" }}
                labelStyle={{ fontWeight: 700, color: "var(--ink)" }}
              />
              <Line
                type="monotone"
                dataKey="revenue"
                name="Revenue"
                stroke="var(--line-revenue)"
                strokeWidth={2.3}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="operatingIncome"
                name="Operating Income"
                stroke="var(--line-operating)"
                strokeWidth={2}
                dot={false}
              />
              <Line type="monotone" dataKey="ebitda" name="EBITDA" stroke="var(--line-ebitda)" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center rounded-xl border border-[var(--line)]">
            <p className="muted text-sm font-semibold">No data found for this period.</p>
          </div>
        )}
      </div>
      <p className="chart-note mt-2 text-xs">All values shown in USD billions.</p>
    </div>
  );
}

function CompanyHeader({ data, label }: { data: FinancialResponse; label: string }) {
  return (
    <div className="mb-4 grid gap-4 sm:grid-cols-3">
      <div className="card p-4">
        <p className="muted text-xs uppercase tracking-[0.12em]">{label}</p>
        <p className="mt-1 font-display text-2xl font-semibold">{data.ticker}</p>
      </div>
      <div className="card p-4">
        <p className="muted text-xs uppercase tracking-[0.12em]">Company</p>
        <p className="mt-1 text-base font-semibold">{data.companyName}</p>
      </div>
      <div className="card p-4">
        <p className="muted text-xs uppercase tracking-[0.12em]">CIK</p>
        <p className="mt-1 text-base font-semibold">{data.cik}</p>
      </div>
    </div>
  );
}

function TickerAutocompleteInput({
  id,
  value,
  placeholder,
  onChange,
  onPick,
  widthClassName
}: {
  id: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onPick: (ticker: string) => void;
  widthClassName?: string;
}) {
  const [suggestions, setSuggestions] = useState<TickerSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    const query = value.trim();
    if (!query) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/tickers?query=${encodeURIComponent(query)}`);
        const payload = (await res.json()) as { suggestions?: TickerSuggestion[] };
        if (!res.ok) {
          setSuggestions([]);
          setShowSuggestions(false);
          return;
        }
        const next = payload.suggestions ?? [];
        setSuggestions(next);
        setShowSuggestions(next.length > 0);
      } catch {
        setSuggestions([]);
        setShowSuggestions(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [value]);

  return (
    <div className={`relative ${widthClassName ?? "sm:w-[280px]"}`}>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          if (suggestions.length > 0) setShowSuggestions(true);
        }}
        onBlur={() => {
          setTimeout(() => setShowSuggestions(false), 120);
        }}
        placeholder={placeholder}
        autoComplete="off"
        className="input-shell h-11 w-full rounded-xl px-4 text-sm font-semibold tracking-[0.02em] outline-none ring-lime-300 transition focus:ring-4"
      />
      {showSuggestions && (
        <div className="card absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl p-1">
          {suggestions.map((item) => (
            <button
              type="button"
              key={`${item.ticker}-${item.title}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(item.ticker)}
              className="suggestion-item w-full rounded-lg px-3 py-2 text-left transition"
            >
              <span className="mr-2 font-semibold">{item.ticker}</span>
              <span className="muted text-xs">{item.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Dashboard() {
  const [tab, setTab] = useState<DashboardTab>("single");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [singleExportOpen, setSingleExportOpen] = useState(false);
  const [compareExportOpen, setCompareExportOpen] = useState(false);

  const [singleInput, setSingleInput] = useState("AAPL");
  const [singleData, setSingleData] = useState<FinancialResponse | null>(null);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [singleLoading, setSingleLoading] = useState(false);

  const [compareLeftInput, setCompareLeftInput] = useState("MSFT");
  const [compareRightInput, setCompareRightInput] = useState("AAPL");
  const [compareLeftData, setCompareLeftData] = useState<FinancialResponse | null>(null);
  const [compareRightData, setCompareRightData] = useState<FinancialResponse | null>(null);
  const [compareLeftError, setCompareLeftError] = useState<string | null>(null);
  const [compareRightError, setCompareRightError] = useState<string | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);

  const canExportSingle = useMemo(() => Boolean(singleData), [singleData]);
  const canExportCompare = useMemo(() => Boolean(compareLeftData && compareRightData), [compareLeftData, compareRightData]);

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);
    window.localStorage.setItem("theme", nextTheme);
  };

  const loadSingle = async (query: string) => {
    setSingleLoading(true);
    setSingleError(null);
    try {
      const payload = await fetchFinancial(query);
      setSingleData(payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load company.";
      setSingleError(message);
      setSingleData(null);
    } finally {
      setSingleLoading(false);
    }
  };

  const loadCompare = async (leftQuery: string, rightQuery: string) => {
    setCompareLoading(true);
    setCompareLeftError(null);
    setCompareRightError(null);

    const [leftResult, rightResult] = await Promise.allSettled([fetchFinancial(leftQuery), fetchFinancial(rightQuery)]);

    if (leftResult.status === "fulfilled") {
      setCompareLeftData(leftResult.value);
    } else {
      setCompareLeftData(null);
      setCompareLeftError(leftResult.reason instanceof Error ? leftResult.reason.message : "Could not load left company.");
    }

    if (rightResult.status === "fulfilled") {
      setCompareRightData(rightResult.value);
    } else {
      setCompareRightData(null);
      setCompareRightError(rightResult.reason instanceof Error ? rightResult.reason.message : "Could not load right company.");
    }

    setCompareLoading(false);
  };

  useEffect(() => {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem("theme") : null;
    const prefersDark =
      typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const nextTheme = saved === "dark" || saved === "light" ? saved : prefersDark ? "dark" : "light";
    setTheme(nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);
  }, []);

  useEffect(() => {
    void loadSingle("AAPL");
  }, []);

  useEffect(() => {
    const onDocMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest("[data-export-menu]")) {
        setSingleExportOpen(false);
        setCompareExportOpen(false);
      }
    };

    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  const onSingleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await loadSingle(singleInput);
  };

  const onCompareSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await loadCompare(compareLeftInput, compareRightInput);
  };

  return (
    <main className="mx-auto max-w-[1250px] px-4 pb-10 pt-6 sm:px-6 lg:px-8 lg:pt-9">
      <section className="hero-shell relative mb-6 rounded-[26px] p-5 shadow-panel backdrop-blur sm:p-8">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
          title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
          className="btn-secondary absolute right-5 top-5 h-10 w-10 rounded-xl p-0 transition hover:opacity-80 sm:right-8 sm:top-8"
        >
          {theme === "light" ? (
            <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path
                d="M21 12.8A8.8 8.8 0 1 1 11.2 3a7.2 7.2 0 0 0 9.8 9.8z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2.5v2.5M12 19v2.5M21.5 12H19M5 12H2.5M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8M18.7 18.7l-1.8-1.8M7.1 7.1L5.3 5.3" />
            </svg>
          )}
        </button>

        <p className="muted mb-2 text-xs uppercase tracking-[0.15em]">Case Dashboard</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">SEC Filing Financial Explorer</h1>
        <p className="muted mt-2 max-w-[70ch] text-sm sm:text-base">
          Revenue, Operating Income, and EBITDA for latest quarters and fiscal years from SEC EDGAR, with Y/Y growth and margin calculations.
        </p>

        <div className="mt-5 inline-flex rounded-xl border border-[var(--input-border)] p-1">
          <button
            type="button"
            onClick={() => setTab("single")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "single" ? "btn-primary" : "btn-secondary"}`}
          >
            Company Overview
          </button>
          <button
            type="button"
            onClick={() => setTab("compare")}
            className={`ml-1 rounded-lg px-4 py-2 text-sm font-semibold ${tab === "compare" ? "btn-primary" : "btn-secondary"}`}
          >
            Compare Companies
          </button>
        </div>
      </section>

      {tab === "single" && (
        <>
          <section className="card mb-6 p-4 sm:p-5">
            <form onSubmit={onSingleSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label htmlFor="single-ticker" className="sr-only">
                Ticker or company
              </label>
              <TickerAutocompleteInput
                id="single-ticker"
                value={singleInput}
                onChange={setSingleInput}
                onPick={(ticker) => {
                  setSingleInput(ticker);
                  void loadSingle(ticker);
                }}
                placeholder="Ticker or company name (e.g., MSFT or Apple)"
                widthClassName="w-full sm:w-[320px]"
              />
              <button
                type="submit"
                disabled={singleLoading}
                className="btn-primary h-11 rounded-xl px-5 text-sm font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {singleLoading ? "Loading..." : "Load Dashboard"}
              </button>
              <div className="relative" data-export-menu>
                <button
                  type="button"
                  disabled={!canExportSingle}
                  onClick={() => setSingleExportOpen((v) => !v)}
                  title="Export"
                  aria-label="Export options"
                  className="btn-secondary h-11 w-11 rounded-xl p-0 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path d="M12 3v11" strokeLinecap="round" />
                    <path d="M8.5 10.5 12 14l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M4 15.5v3.5A1.5 1.5 0 0 0 5.5 20.5h13A1.5 1.5 0 0 0 20 19v-3.5" strokeLinecap="round" />
                    <rect x="3.5" y="17.5" width="17" height="3" rx="1.2" />
                  </svg>
                </button>
                {singleExportOpen && canExportSingle && (
                  <div className="card absolute right-0 z-20 mt-2 w-44 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (singleData) exportSingleCsv(singleData);
                        setSingleExportOpen(false);
                      }}
                      className="suggestion-item w-full rounded-lg px-3 py-2 text-left text-sm font-semibold"
                    >
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (singleData) exportSingleExcel(singleData);
                        setSingleExportOpen(false);
                      }}
                      className="suggestion-item w-full rounded-lg px-3 py-2 text-left text-sm font-semibold"
                    >
                      Export Excel
                    </button>
                  </div>
                )}
              </div>
            </form>
          </section>

          {singleError && (
            <section className="alert-error card mb-6 p-4">
              <p className="font-semibold">Could not load data</p>
              <p className="text-sm">{singleError}</p>
            </section>
          )}

          {!singleError && !singleData && singleLoading && (
            <section className="card muted mb-6 p-8 text-center">Fetching SEC filing data...</section>
          )}

          {singleData && (
            <>
              <CompanyHeader data={singleData} label="Ticker" />
              <section className="grid gap-6 xl:grid-cols-2">
                <div className="space-y-6">
                  <PanelTable title="Last 8 Quarters" rows={singleData.quarters} />
                  <TrendChart title="Quarterly Trend" rows={singleData.quarters} />
                </div>
                <div className="space-y-6">
                  <PanelTable title="Last 3 Fiscal Years" rows={singleData.years} />
                  <TrendChart title="Annual Trend" rows={singleData.years} />
                </div>
              </section>
            </>
          )}
        </>
      )}

      {tab === "compare" && (
        <>
          <section className="card mb-6 p-4 sm:p-5">
            <form onSubmit={onCompareSubmit} className="flex flex-col gap-2 xl:flex-row xl:items-center">
              <label htmlFor="compare-left" className="sr-only">
                Left company
              </label>
              <TickerAutocompleteInput
                id="compare-left"
                value={compareLeftInput}
                onChange={setCompareLeftInput}
                onPick={setCompareLeftInput}
                placeholder="Company A (e.g., MSFT)"
                widthClassName="w-full xl:w-[280px]"
              />
              <label htmlFor="compare-right" className="sr-only">
                Right company
              </label>
              <TickerAutocompleteInput
                id="compare-right"
                value={compareRightInput}
                onChange={setCompareRightInput}
                onPick={setCompareRightInput}
                placeholder="Company B (e.g., AAPL)"
                widthClassName="w-full xl:w-[280px]"
              />
              <button
                type="submit"
                disabled={compareLoading}
                className="btn-primary h-11 rounded-xl px-5 text-sm font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {compareLoading ? "Comparing..." : "Compare Stocks"}
              </button>
              <div className="relative" data-export-menu>
                <button
                  type="button"
                  disabled={!canExportCompare}
                  onClick={() => setCompareExportOpen((v) => !v)}
                  title="Export comparison"
                  aria-label="Export comparison options"
                  className="btn-secondary h-11 w-11 rounded-xl p-0 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path d="M12 3v11" strokeLinecap="round" />
                    <path d="M8.5 10.5 12 14l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M4 15.5v3.5A1.5 1.5 0 0 0 5.5 20.5h13A1.5 1.5 0 0 0 20 19v-3.5" strokeLinecap="round" />
                    <rect x="3.5" y="17.5" width="17" height="3" rx="1.2" />
                  </svg>
                </button>
                {compareExportOpen && canExportCompare && (
                  <div className="card absolute right-0 z-20 mt-2 w-56 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (compareLeftData && compareRightData) exportCompareCsv(compareLeftData, compareRightData);
                        setCompareExportOpen(false);
                      }}
                      className="suggestion-item w-full rounded-lg px-3 py-2 text-left text-sm font-semibold"
                    >
                      Export Compare CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (compareLeftData && compareRightData) exportCompareExcel(compareLeftData, compareRightData);
                        setCompareExportOpen(false);
                      }}
                      className="suggestion-item w-full rounded-lg px-3 py-2 text-left text-sm font-semibold"
                    >
                      Export Compare Excel
                    </button>
                  </div>
                )}
              </div>
            </form>
          </section>

          {(compareLeftError || compareRightError) && (
            <section className="card mb-6 grid gap-3 p-4 md:grid-cols-2">
              <div className={`rounded-lg p-3 ${compareLeftError ? "alert-error" : "card"}`}>
                <p className="font-semibold">Left Company</p>
                <p className="text-sm">{compareLeftError ?? "Loaded successfully."}</p>
              </div>
              <div className={`rounded-lg p-3 ${compareRightError ? "alert-error" : "card"}`}>
                <p className="font-semibold">Right Company</p>
                <p className="text-sm">{compareRightError ?? "Loaded successfully."}</p>
              </div>
            </section>
          )}

          {(compareLeftData || compareRightData) && (
            <section className="grid gap-6 xl:grid-cols-2">
              {compareLeftData && (
                <div>
                  <CompanyHeader data={compareLeftData} label="Company A" />
                  <div className="space-y-6">
                    <PanelTable title="Last 8 Quarters" rows={compareLeftData.quarters} />
                    <PanelTable title="Last 3 Fiscal Years" rows={compareLeftData.years} />
                  </div>
                </div>
              )}
              {compareRightData && (
                <div>
                  <CompanyHeader data={compareRightData} label="Company B" />
                  <div className="space-y-6">
                    <PanelTable title="Last 8 Quarters" rows={compareRightData.quarters} />
                    <PanelTable title="Last 3 Fiscal Years" rows={compareRightData.years} />
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
