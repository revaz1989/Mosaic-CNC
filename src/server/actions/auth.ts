"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  hashPassword,
  verifyPassword,
  MIN_PASSWORD_LENGTH,
} from "@/lib/auth/password";
import {
  createSession,
  invalidateAllUserSessions,
  invalidateSessionToken,
} from "@/lib/auth/session";
import {
  clearSessionCookie,
  readSessionCookie,
  setSessionCookie,
} from "@/lib/auth/cookies";
import { isLoginBlocked, recordLoginAttempt } from "@/lib/auth/rate-limit";
import { getCurrentUser } from "@/lib/auth/current-user";
import { routing, type AppLocale } from "@/i18n/routing";

function normalizeLocale(raw: unknown): AppLocale {
  const value = String(raw ?? "");
  return (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

async function requestContext() {
  const hdrs = await headers();
  const forwarded = hdrs.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || hdrs.get("x-real-ip") || null;
  const userAgent = hdrs.get("user-agent");
  return { ip, userAgent };
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export interface LoginState {
  error?: string;
}

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const locale = normalizeLocale(formData.get("locale"));
  const parsed = loginSchema.safeParse({
    email: String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
    password: String(formData.get("password") ?? ""),
  });

  if (!parsed.success) {
    return { error: "auth.invalidCredentials" };
  }

  const { email, password } = parsed.data;
  const { ip, userAgent } = await requestContext();

  if (await isLoginBlocked(email, ip)) {
    return { error: "auth.tooManyAttempts" };
  }

  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    await recordLoginAttempt(email, ip, false);
    return { error: "auth.invalidCredentials" };
  }

  if (!user.isActive) {
    await recordLoginAttempt(email, ip, false);
    return { error: "auth.accountInactive" };
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    await recordLoginAttempt(email, ip, false);
    return { error: "auth.invalidCredentials" };
  }

  await recordLoginAttempt(email, ip, true);
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const { token, expiresAt } = await createSession(user.id, {
    ipAddress: ip,
    userAgent,
  });
  await setSessionCookie(token, expiresAt);

  redirect(
    user.mustChangePassword
      ? `/${locale}/change-password`
      : user.role === "CLIENT"
        ? "/" + locale + "/portal"
        : "/" + locale + "/dashboard",
  );
}

// ---------------------------------------------------------------------------
// Logout
// ---------------------------------------------------------------------------

export async function logoutAction(formData: FormData): Promise<void> {
  const locale = normalizeLocale(formData.get("locale"));
  const token = await readSessionCookie();
  if (token) {
    await invalidateSessionToken(token);
  }
  await clearSessionCookie();
  redirect(`/${locale}/login`);
}

// ---------------------------------------------------------------------------
// Change password
// ---------------------------------------------------------------------------

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(MIN_PASSWORD_LENGTH),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "auth.passwordsDoNotMatch",
  });

export interface ChangePasswordState {
  error?: string;
  success?: boolean;
}

export async function changePasswordAction(
  _prev: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const locale = normalizeLocale(formData.get("locale"));
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/${locale}/login`);
  }

  const raw = {
    currentPassword: String(formData.get("currentPassword") ?? ""),
    newPassword: String(formData.get("newPassword") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  };

  if (raw.newPassword.length < MIN_PASSWORD_LENGTH) {
    return { error: "auth.passwordTooShort" };
  }

  const parsed = changePasswordSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message;
    return {
      error:
        issue === "auth.passwordsDoNotMatch"
          ? issue
          : "auth.passwordsDoNotMatch",
    };
  }

  const valid = await verifyPassword(
    user.passwordHash,
    parsed.data.currentPassword,
  );
  if (!valid) {
    return { error: "auth.invalidCredentials" };
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, mustChangePassword: false },
  });

  // Invalidate other sessions, then re-establish the current one.
  await invalidateAllUserSessions(user.id);
  const { ip, userAgent } = await requestContext();
  const { token, expiresAt } = await createSession(user.id, {
    ipAddress: ip,
    userAgent,
  });
  await setSessionCookie(token, expiresAt);

  redirect(
    user.role === "CLIENT"
      ? "/" + locale + "/portal"
      : "/" + locale + "/dashboard",
  );
}
