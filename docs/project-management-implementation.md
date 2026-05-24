# Project Management (Production v2) — Implementation Plan

**Project:** Stone Mosaic ERP
**Module:** rename **Production → Project management**; turn a job into a full, order-driven project with a flexible stage checklist (client requests 1.8 + 1.11).
**Status:** PLANNED (design only — confirmed approach: flexible stage-checklist, auto-create from order, plan-first).
**Date:** 2026-05-25

---

## 0. Goal
When an order is placed, a **Project** is created automatically and the owner can track it through its whole life — from making templates to installing the tiles on the wall — seeing the design (geometry) and the price for the tile quantity at every step.

## 1. What exists today
- `ProductionJob` with a **fixed status enum** (`PLANNED → STOCK_CONFIRMED → CUTTING ⇄ CUTTING_STOPPED → ASSEMBLY → COMPLETED`, + `CANCELLED`) and validated transitions (`src/lib/validation/production.ts`).
- A job is created **manually** from an order ("Create production job", `order.service.createJobForOrder`) or stand-alone.
- A job links to a `quoteId`/`orderId`, has `JobConsumption` (slab area used), and a remnant-finder.
- Nav section "Production" → Jobs.

Limitation: a single status can't express the client's ~10-step lifecycle (some steps are gates, some are durations like glue curing), and projects aren't auto-created.

## 2. What the client wants (1.8 + 1.11)
- Rename **Production → "Project management"**.
- **Auto-create a project the moment an order is placed.**
- Track the full lifecycle: **Templates → find/allocate materials → adjust sizes to the customer's request → adjust the DXF (or reuse one from the pattern/calculator history, showing geometry + price for that tile quantity) → CNC waterjet cutting → assembly → glue curing time → packaging → delivery → installation on the wall.**
- **Templates are a first-class step** — the number of templates affects production speed/scheduling (1.11).
- At any step, see **the design (geometry) and the price for the given tile quantity.**

## 3. Design principle (confirmed): flexible stage-checklist
Instead of one longer status enum, each project owns an **ordered list of stages** (a checklist). Each stage has its own status and timestamps, so:
- gate steps (cutting, assembly) and duration steps (glue curing, delivery) both fit;
- stages can be skipped/reordered without code changes;
- you always see *where* a project is and how long each step took.
The project keeps a lightweight overall status derived from its stages (e.g., the first non-done stage = "current stage"; all done = COMPLETED).

## 4. Data model (proposed)
Keep `ProductionJob` as the entity (surface it as **"Project"** in the UI) and add a child stage table. Conventions: cuid ids, `version` for edits, `recordAudit` on mutations, additive migration.

```prisma
enum ProjectStageKind {
  TEMPLATES
  MATERIALS          // find/allocate stone + consumables
  SIZE_DXF_ADJUST    // adjust sizes to customer request / adjust or pick DXF
  CUTTING            // CNC waterjet
  ASSEMBLY
  GLUE_CURING        // curing/drying time
  PACKAGING
  DELIVERY
  INSTALLATION       // placing tiles on the wall
}

enum ProjectStageStatus { PENDING IN_PROGRESS DONE SKIPPED }

model ProjectStage {
  id          String             @id @default(cuid())
  jobId       String
  kind        ProjectStageKind
  sortOrder   Int
  status      ProjectStageStatus @default(PENDING)
  startedAt   DateTime?
  completedAt DateTime?
  notes       String?
  // 1.11: templates step carries a count that informs scheduling.
  quantity    Int?
  createdAt   DateTime           @default(now())
  updatedAt   DateTime           @updatedAt
  version     Int                @default(1)
  job         ProductionJob      @relation(fields: [jobId], references: [id], onDelete: Cascade)

  @@index([jobId])
  @@unique([jobId, kind])
}
```
Add to `ProductionJob`: `stages ProjectStage[]`, `tileQuantity Int?` (how many tiles this project produces — drives "price for that quantity"), and keep `orderId`/`quoteId`. Optionally `templateCount Int?` (or store it on the TEMPLATES stage's `quantity`).

The 9 stages above become the **default seeded checklist** (in order) for every new project; `quantity` on TEMPLATES = number of templates (1.11).

## 5. Auto-create from an order (1.8)
Hook into order creation. Today `order.service.acceptQuoteCreateOrder` creates the `Order` (idempotent per quote). Extend that transaction (or a follow-on) to also:
1. create a `ProductionJob` for the order (idempotent — one project per order), carrying `quoteId`, `tileQuantity` (from the order/quote), and
2. seed the 9 default `ProjectStage` rows (`PENDING`, in order).
So "place order → project appears in Project management" with no manual step. (Keep the manual "create job" too, for ad-hoc projects.)

## 6. Geometry + price + quantity at every step
The project view shows, from the linked quote/pattern:
- **Geometry**: the saved **pattern thumbnail/SVG** (now stored after request 1.6) or the quote's `calculationOutput`/DXF; "adjust DXF / reuse from history" = re-pick or replace the linked pattern.
- **Price for the tile quantity**: `quote.quotedPrice` (per tile) × `tileQuantity` (+ show the per-tile breakdown incl. the new consumables line).
- **Materials**: the existing `JobConsumption` + remnant finder feed the MATERIALS stage (which slabs/offcuts to use).

## 7. Services / actions / RBAC / UI
- **Services** (`production.service.ts`): `seedProjectStages(jobId)`, `advanceStage(stageId, status)`, `setStageQuantity`, `getProject` (job + stages + quote geometry/price). Reuse consumption/remnants.
- **Actions**: stage status/qty updates (`JOBS_MANAGE`), all audited.
- **RBAC**: stays `JOBS_VIEW`/`JOBS_MANAGE` (Operator + Admin per the new matrix). Sales can view.
- **UI**: rename nav "Production" → **"Project management"** (`nav.projects`); `/production/jobs` becomes the projects list (or add `/projects`). Project detail = a **stage stepper/checklist** (advance/skip, timestamps, per-stage notes), the design preview + price×qty panel, the materials/consumption panel, and template count. Keep job number.
- **i18n**: `nav.projects`, `project.*`, `projectStage.*` (the 9 kinds), stage statuses — en + ka.

## 8. Migration plan
One additive migration `phase6_projects`: `ProjectStageKind` + `ProjectStageStatus` enums, `ProjectStage` table, `ProductionJob.tileQuantity` (+ optional `templateCount`). No destructive change; existing jobs get stages lazily (seed on first open) or via a backfill.

## 9. Phased rollout (ship → review per the project workflow)
- **P1**: schema + migration + stage seeding + auto-create on order; rename Production→Project management (nav/labels). Existing job status flow still works.
- **P2**: project detail = stage checklist UI (advance/skip/timestamps/notes) + template count (1.11).
- **P3**: design preview + price×quantity panel (pull geometry from pattern/quote); "adjust/replace DXF or pick from history".
- **P4** (optional): simple scheduling — template count + per-stage durations → an estimated finish; dashboard of projects by current stage.

## 10. Test plan (Codex)
Order accepted → exactly one project auto-created with 9 seeded stages in order; advancing stages sets timestamps; skip works; stage status is idempotent/optimistic-locked; template count saves; project shows correct price (per-tile × quantity) + geometry; RBAC (Operator manages stages, Sales views, Warehouse/Accountant blocked); regressions (existing jobs, consumption, remnants, `pnpm verify`, fresh-DB migrate, Docker).

## 11. Open questions / decisions for the owner
1. **tileQuantity source** — does the order/quote already imply a tile count, or add a quantity field on the order at acceptance? (Quotes are currently per-tile.)
2. **One project per order**, or allow splitting an order into multiple projects (e.g., per room/wall)?
3. **Glue curing / delivery** — track as simple done/at-date stages now, or real durations/scheduling (P4)?
4. **Stages fixed vs editable** — is the 9-stage list always the same, or should some projects add/remove stages?
5. Keep the old `ProductionJobStatus` enum as the derived overall status, or drop it once stages exist?
6. Should "adjust DXF" actually replace the linked pattern/geometry, or just attach a new file to the project?

*Grounded in the current code: `ProductionJob`/`JobConsumption` (`src/server/services/production.service.ts`), `JOB_STATUSES`/transitions (`src/lib/validation/production.ts`), order→job (`order.service.ts`), and pattern geometry/SVG storage added in request 1.6.*
