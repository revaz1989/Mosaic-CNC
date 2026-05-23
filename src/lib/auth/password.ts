import { hash, verify } from "@node-rs/argon2";

// Argon2id parameters (OWASP-recommended baseline).
const ARGON2_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

function pepper(): string {
  return process.env.PASSWORD_PEPPER ?? "";
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password + pepper(), ARGON2_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, password + pepper());
  } catch {
    return false;
  }
}

export const MIN_PASSWORD_LENGTH = 10;
