import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { recordAudit, listAuditLogs } from "../src/server/services/audit.service";

async function main() {
  const actor = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  let createdId: string | null = null;
  try {
    await recordAudit({
      actorId: actor.id,
      action: "smoke.test",
      entityType: "Smoke",
      entityId: "smoke-1",
      metadata: { hello: "world" },
    });

    const { rows } = await listAuditLogs(1, 20);
    const entry = rows.find((r) => r.action === "smoke.test");
    assert.ok(entry, "audit entry written and listed");
    createdId = entry!.id;
    assert.equal(entry!.actorEmail, actor.email, "actor email resolved");
    assert.equal(entry!.entityType, "Smoke", "entity type recorded");

    console.log("SMOKE OK: audit write + list + actor-email resolution.");
  } finally {
    if (createdId) await prisma.auditLog.deleteMany({ where: { id: createdId } });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
