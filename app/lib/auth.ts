import { NextRequest } from "next/server";
import { verifyAccessToken, verifyRefreshToken, JWT_COOKIE_NAME,} from "@/app/lib/jwt";
import { db } from "@/src/prisma/db";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AuthUser {
  id: number;
  email: string;
  name?: string | null;
}

/**
 * Extract and verify the current user from an incoming request.
 * Checks Authorization header first, then refresh cookie.
 */
export async function getCurrentUser(
  request: NextRequest
): Promise<AuthUser | null> {
  let userId: number | null = null;

  // 1. Try access token from Authorization header
  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const payload = await verifyAccessToken(token);

    if (payload) {
      const id = Number(payload.sub);

      if (Number.isSafeInteger(id) && id > 0) {
        userId = id;
      }
    }
  }

  // 2. Fall back to refresh token cookie
  if (userId === null) {
    const refreshToken = request.cookies.get(JWT_COOKIE_NAME)?.value;

    if (refreshToken) {
      const payload = await verifyRefreshToken(refreshToken);

      if (payload) {
        const id = Number(payload.sub);

        if (Number.isSafeInteger(id) && id > 0) {
          userId = id;
        }
      }
    }
  }

  // 3. Reject unauthenticated requests
  if (userId === null) {
    return null;
  }

  // 4. Retrieve user from PostgreSQL
  const user = await db.orm.public.User.first({
    id: userId,
  });

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

/**
 * Authentication check for protected API routes.
 */
export async function requireAuth(
  request: NextRequest
): Promise<AuthUser | null> {
  return getCurrentUser(request);
}