import { destroySession } from "@/lib/session";

// Both public renderers submit an ordinary HTML form. Match the origin check
// that protects portal server actions, including behind the production proxy.
export async function POST(request: Request) {
  const origin = new URL(process.env.SITE_URL || request.url).origin;
  if (request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
  await destroySession();
  return new Response(null, {
    status: 303,
    headers: { Location: "/portal/login", "Cache-Control": "no-store" },
  });
}
