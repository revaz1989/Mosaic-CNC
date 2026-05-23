import { cookies } from "next/headers";

export function sessionCookieName(): string {
  return process.env.SESSION_COOKIE_NAME ?? "stone_mosaic_session";
}

export async function setSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  const store = await cookies();
  store.set(sessionCookieName(), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(sessionCookieName());
}

export async function readSessionCookie(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(sessionCookieName())?.value;
}
