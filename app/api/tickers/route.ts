import { NextRequest, NextResponse } from "next/server";

type TickerRecord = {
  ticker: string;
  title: string;
};

type SecTickerRecord = {
  ticker: string;
  title: string;
};

let tickerCache: TickerRecord[] | null = null;

async function loadTickerCache(): Promise<TickerRecord[]> {
  if (tickerCache) return tickerCache;

  const res = await fetch("https://www.sec.gov/files/company_tickers.json", {
    headers: {
      "User-Agent":
        process.env.SEC_API_USER_AGENT ?? "CatRockCaseDashboard/1.0 (contact: example@example.com)",
      Accept: "application/json"
    },
    next: { revalidate: 86400 }
  });

  if (!res.ok) {
    throw new Error(`Failed to load ticker mapping (${res.status}).`);
  }

  const json = (await res.json()) as Record<string, SecTickerRecord>;
  tickerCache = Object.values(json)
    .map((item) => ({ ticker: item.ticker.toUpperCase(), title: item.title }))
    .sort((a, b) => a.ticker.localeCompare(b.ticker));

  return tickerCache;
}

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("query") ?? "").trim().toUpperCase();
  if (!query) return NextResponse.json({ suggestions: [] as TickerRecord[] });

  try {
    const allTickers = await loadTickerCache();
    const scored = allTickers
      .map((item) => {
        const ticker = item.ticker.toUpperCase();
        const title = item.title.toUpperCase();

        let score = -1;
        if (ticker === query) score = 100;
        else if (ticker.startsWith(query)) score = 90;
        else if (title === query) score = 80;
        else if (title.startsWith(query)) score = 70;
        else if (title.includes(query)) score = 60;

        return { item, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.item.ticker.localeCompare(b.item.ticker);
      });

    const suggestions = scored.slice(0, 12).map((entry) => entry.item);
    return NextResponse.json({ suggestions });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
