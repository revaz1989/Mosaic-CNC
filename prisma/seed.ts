import "dotenv/config";
import { prisma } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth/password";

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const name = process.env.BOOTSTRAP_ADMIN_NAME ?? "Administrator";

  if (!email || !password) {
    throw new Error(
      "BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be set to seed the first admin.",
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin user "${email}" already exists — skipping creation.`);
  } else {
    const passwordHash = await hashPassword(password);
    await prisma.user.create({
      data: {
        email,
        name,
        passwordHash,
        role: "ADMIN",
        isActive: true,
        mustChangePassword: true,
        locale: process.env.DEFAULT_LOCALE ?? "ka",
      },
    });
    console.log(`Created bootstrap admin "${email}". Change the password on first login.`);
  }

  // Default calculator/costing settings (used from Phase 2 onward).
  const defaultSettings: Record<string, unknown> = {
    defaultCurrency: "GEL",
    defaultWasteFactorPercent: 12.5,
    machineRatePerHour: 0,
    labourRatePerHour: 0,
    defaultMarkupPercent: 30,
  };

  for (const [key, value] of Object.entries(defaultSettings)) {
    await prisma.appSetting.upsert({
      where: { key },
      create: { key, value: value as never },
      update: {},
    });
  }

  console.log("Seed complete.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
