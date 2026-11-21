import { getPublicAccount } from "@/lib/public-session";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getPublicAccount(), { headers: { "Cache-Control": "private, no-store" } });
}
