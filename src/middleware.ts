import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";

// Defence in depth: requests to the signed-in portal without a valid session
// are redirected before any page code runs. Every page, server action and
// route still checks the user, role and NREN itself (src/lib/session.ts).

const PUBLIC_PORTAL = ["/portal/login", "/portal/signup", "/portal/forgot", "/portal/reset", "/portal/mfa"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PORTAL.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();

  const token = req.cookies.get("nren_session")?.value;
  let ok = false;
  if (token && process.env.SESSION_SECRET) {
    try {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.SESSION_SECRET), { algorithms: ["HS256"] });
      ok = payload.stage === "full";
    } catch {
      ok = false;
    }
  }
  if (ok) return NextResponse.next();

  // API-like routes get a status code; pages get the login screen.
  if (pathname.startsWith("/portal/evidence") || pathname.endsWith("/export")) {
    return new NextResponse("Unauthorised", { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/portal/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/portal/:path*"] };
