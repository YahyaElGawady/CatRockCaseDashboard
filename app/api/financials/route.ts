import { NextRequest, NextResponse } from "next/server";
import { buildFinancialsByTicker } from "@/lib/sec";

export const revalidate = 3600;

export async function GET(request: NextRequest) {
  const ticker = request.nextUrl.searchParams.get("ticker") ?? "";

  if (!ticker.trim()) {
    return NextResponse.json({ error: "Query param 'ticker' is required." }, { status: 400 });
  }

  try {
    const data = await buildFinancialsByTicker(ticker);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
