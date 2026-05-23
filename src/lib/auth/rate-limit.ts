import { prisma } from "@/lib/db";

const WINDOW_MINUTES = 15;
const MAX_FAILED_PER_EMAIL = 8;
const MAX_FAILED_PER_IP = 20;

function windowStart(): Date {
  return new Date(Date.now() - WINDOW_MINUTES * 60 * 1000);
}

/** Returns true when the email or source IP has too many recent failures. */
export async function isLoginBlocked(
  email: string,
  ip?: string | null,
): Promise<boolean> {
  const since = windowStart();

  const failedForEmail = await prisma.loginAttempt.count({
    where: { email, successful: false, createdAt: { gte: since } },
  });
  if (failedForEmail >= MAX_FAILED_PER_EMAIL) return true;

  if (ip) {
    const failedForIp = await prisma.loginAttempt.count({
      where: { ipAddress: ip, successful: false, createdAt: { gte: since } },
    });
    if (failedForIp >= MAX_FAILED_PER_IP) return true;
  }

  return false;
}

export async function recordLoginAttempt(
  email: string,
  ip: string | null,
  successful: boolean,
): Promise<void> {
  await prisma.loginAttempt.create({
    data: { email, ipAddress: ip, successful },
  });
}
