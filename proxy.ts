import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyAccessToken, verifyRefreshToken, JWT_COOKIE_NAME,} from "@/app/lib/jwt";

// Routes that don't require authentication
const publicPaths = [
  "/",
  "/about",
  "/sermons",
  "/privacy",
  "/terms",
  "/disclaimer",
  "/api/auth/",
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Check if the path is public
  const isPublic = publicPaths.some(
    (path) => pathname === path || pathname.startsWith(path + "/")
  );

  if (isPublic) {
    return NextResponse.next();
  }

  // For dashboard routes, check authentication
  if (pathname.startsWith("/dashboard")) {
    // Try access token from Authorization header first (API/mobile clients)
    const authHeader = request.headers.get("authorization");
    let isAuthenticated = false;

    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const payload = await verifyAccessToken(token);
      isAuthenticated = !!payload;
    }

    // Fall back to refresh cookie for browser clients
if (!isAuthenticated) {
  const refreshToken = request.cookies.get(JWT_COOKIE_NAME)?.value;

  if (refreshToken) {
    const payload = await verifyRefreshToken(refreshToken);
    isAuthenticated = !!payload;
  }
}

    if (!isAuthenticated) {
      // Redirect to home page (login/register available there)
      const url = new URL("/", request.url);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

// Configure which paths the proxy runs on
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
