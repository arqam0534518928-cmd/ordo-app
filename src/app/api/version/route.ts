export function GET() {
  return Response.json({ version: process.env.ORDO_BUILD_ID }, {
    headers: { "Cache-Control": "private, no-store, must-revalidate" },
  });
}
