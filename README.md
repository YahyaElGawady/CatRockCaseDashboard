# SEC Financial Dashboard

Single-page financial dashboard for any US-listed ticker using SEC EDGAR filings.

## Features

- Ticker search for US-listed companies.
- Revenue, Operating Income, EBITDA from SEC company facts.
- Calculated Y/Y growth, operating margin, EBITDA margin.
- Left panel: latest 8 quarters.
- Right panel: latest 3 fiscal years.
- Responsive layout for mobile, tablet, and desktop.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## SEC User-Agent

Set `SEC_API_USER_AGENT` in `.env.local` with your contact info because SEC recommends an identifying user-agent.

## Deploy to Vercel

1. Push this project to GitHub.
2. Import the repo in Vercel.
3. Add environment variable:
   - `SEC_API_USER_AGENT`: `CatRockCaseDashboard/1.0 (your-email@example.com)`
4. Deploy.

The dashboard route is `/` and API route is `/api/financials?ticker=AAPL`.
