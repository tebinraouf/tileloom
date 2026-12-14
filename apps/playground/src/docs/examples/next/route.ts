// Stands in for your API. Next.js answers GET /api/sales with this, from the server.
const sales = {
  total: 18240,
  previousTotal: 16990,
  days: [
    { date: '2026-11-24', items: 212 },
    { date: '2026-11-25', items: 198 },
    { date: '2026-11-26', items: 240 },
    { date: '2026-11-27', items: 305 },
    { date: '2026-11-28', items: 331 },
    { date: '2026-11-29', items: 289 },
    { date: '2026-11-30', items: 254 },
  ],
};

export function GET() {
  return Response.json(sales);
}
