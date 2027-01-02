import sql from "@/app/api/utils/sql";

// POST /api/count {step, version} — from the iPhone app, once per install and step
// (apps/mobile/src/utils/count.ts). Only a total per day goes up: no user, device or IP
// address is stored, and the request carries no sign-in.
const STEPS = new Set(["open", "sample", "signin", "document"]);

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { step?: unknown; version?: unknown } | null;
  const step = body?.step;
  const version = body?.version;
  if (typeof step !== "string" || !STEPS.has(step) || typeof version !== "string" || !/^\d{1,3}(\.\d{1,3}){1,2}$/.test(version)) {
    return Response.json({ error: "Unknown step" }, { status: 400 });
  }
  const country = request.headers.get("x-vercel-ip-country") ?? "";
  try {
    await sql`
      INSERT INTO app_counts (day, step, version, country, total)
      VALUES ((now() AT TIME ZONE 'UTC')::date, ${step}, ${version}, ${/^[A-Z]{2}$/.test(country) ? country : ""}, 1)
      ON CONFLICT (day, step, version, country) DO UPDATE SET total = app_counts.total + 1
    `;
  } catch (e) {
    console.error("Count failed", e);
    return Response.json({ error: "Not counted" }, { status: 503 }); // the app tries again later
  }
  return new Response(null, { status: 204 });
}
