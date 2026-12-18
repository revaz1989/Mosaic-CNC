import { Check, CirclePause } from "lucide-react";
import type { getJob } from "@/server/services/production.service";
import {
  issues,
  nextStep,
  phase,
  phaseTitles,
  readWorkflow,
  type Step,
} from "@/lib/production/workflow";
import { Command, CureGate } from "./project-controls";
import { DesignField } from "./production-forms";
import { Input } from "@/components/ui/input";
import { prisma } from "@/lib/db";

type Job = NonNullable<Awaited<ReturnType<typeof getJob>>>;

export function ProjectStages({ step, ka }: { step: Step; ka: boolean }) {
  const active = phase(step);
  return (
    <ol
      className="grid grid-cols-2 gap-2 lg:grid-cols-4"
      aria-label={ka ? "ეტაპები" : "Production stages"}
    >
      {phaseTitles(ka).map((title, i) => (
        <li
          key={i}
          aria-current={i === active ? "step" : undefined}
          className={
            "flex items-center gap-2 rounded-lg border p-3 text-sm font-medium " +
            (i === active
              ? "border-primary bg-primary text-primary-foreground"
              : i < active
                ? "bg-emerald-50 text-emerald-900"
                : "bg-card text-muted-foreground")
          }
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-xs">
            {i < active ? <Check className="size-4" /> : i + 1}
          </span>
          {title}
        </li>
      ))}
    </ol>
  );
}

function Confirm({ name, label }: { name: string; label: string }) {
  return (
    <label className="flex items-start gap-2">
      <input
        type="checkbox"
        name={name}
        required
        className="mt-0.5 size-4 shrink-0 accent-primary"
      />
      <span>{label}</span>
    </label>
  );
}

export async function WorkshopActions({
  job,
  ka,
  admin,
  canConsume,
}: {
  job: Job;
  ka: boolean;
  admin: boolean;
  canConsume: boolean;
}) {
  const l = (en: string, geo: string) => (ka ? geo : en);
  const flow = readWorkflow(job.workflow);
  const step = nextStep(job.status, flow);
  const props = { id: job.id, version: job.version, ka };
  const standalone = !job.quoteId && !job.orderId;
  const allowDesign = step === "prepare" && (standalone || !job.patternId);
  const patterns = allowDesign
    ? await prisma.pattern.findMany({
        where: { isActive: true },
        select: { id: true, code: true, name: true },
        orderBy: { name: "asc" },
      })
    : [];
  const shortage =
    !job.stockReady && ["prepare", "cut", "resume"].includes(step);
  const cutting = job.status === "CUTTING" && step !== "prepare";
  const used = new Set(
    job.consumptions
      .filter((c) => !job.approvedAt || c.createdAt >= job.approvedAt)
      .map((c) => c.slab.materialId),
  );
  const needUsage =
    cutting &&
    (!used.size ||
      job.snapshot?.price.consumption.some((s) => !used.has(s.id)));
  return (
    <div className="no-print grid min-w-0 gap-4 text-sm">
      {!job.approved ? (
        <p role="alert" className="text-destructive">
          {issues.mismatch[ka ? 1 : 0]}
        </p>
      ) : shortage ? (
        <>
          <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
            {issues.shortage[ka ? 1 : 0]}
          </p>
          <Command
            {...props}
            action="reserve"
            label={l("Retry reservation", "დაჯავშნის ხელახლა ცდა")}
          />
        </>
      ) : (
        <>
          {step === "prepare" && (
            <Command
              {...props}
              action="prepare"
              label={l("Confirm preparation", "მომზადების დადასტურება")}
            >
              {allowDesign && (
                <DesignField patterns={patterns} current={job.patternId} />
              )}
              {(standalone || !job.tileQuantity) && (
                <label className="grid gap-1">
                  {l("Tiles", "ფილების რაოდენობა")}
                  <Input
                    name="tileQuantity"
                    type="number"
                    required
                    min="1"
                    max="10000000"
                    defaultValue={job.tileQuantity || undefined}
                  />
                </label>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  {l("Templates", "შაბლონების რაოდენობა")}
                  <Input
                    name="templates"
                    type="number"
                    required
                    min="0"
                    defaultValue={
                      job.stages.find((s) => s.kind === "TEMPLATES")
                        ?.quantity ?? 0
                    }
                  />
                </label>
                <label className="grid gap-1">
                  {l("Planned hours", "დაგეგმილი საათები")}
                  <Input
                    name="plannedDurationHours"
                    type="number"
                    min="0.25"
                    step="0.25"
                    max="100000"
                    defaultValue={
                      job.plannedDurationMinutes
                        ? Math.ceil(job.plannedDurationMinutes / 15) / 4
                        : undefined
                    }
                  />
                </label>
              </div>
              <label className="grid gap-1">
                {l("DXF / CAM file and revision", "DXF / CAM ფაილი და ვერსია")}
                <Input
                  name="cam"
                  required
                  maxLength={120}
                  placeholder="CAM-017 · v2"
                />
              </label>
              <Confirm
                name="verified"
                label={l(
                  "Drawing, scale, part layout and CAM match the approved design.",
                  "ნახაზი, მასშტაბი, დეტალების განლაგება და CAM შეესაბამება დამტკიცებულ დიზაინს.",
                )}
              />
              <Confirm
                name="stock"
                label={l(
                  "Stone, thickness, fit and template count checked.",
                  "ქვა, სისქე, განთავსება და შაბლონების რაოდენობა შემოწმებულია.",
                )}
              />
              <div className="flex flex-wrap gap-4 border-t pt-3">
                <label>
                  <input type="checkbox" name="delivery" />{" "}
                  {l("Delivery", "მიტანა")}
                </label>
                <label>
                  <input type="checkbox" name="installation" />{" "}
                  {l("Installation", "მონტაჟი")}
                </label>
              </div>
            </Command>
          )}
          {step === "cut" && (
            <Command
              {...props}
              action="cut"
              label={l("Start waterjet cutting", "წყლის ჭავლით ჭრის დაწყება")}
            />
          )}
          {step === "resume" && (
            <Command
              {...props}
              action="resume"
              label={l("Resume cutting", "ჭრის გაგრძელება")}
            />
          )}
          {cutting && (
            <>
              <div className="flex items-center gap-2">
                <CirclePause className="size-4" />
                <Command
                  {...props}
                  action="pause"
                  secondary
                  label={l("Pause cutting", "ჭრის შეჩერება")}
                />
              </div>
              {canConsume && (
                <div className="rounded-lg border p-3">
                  <Command
                    {...props}
                    action="consume"
                    secondary
                    label={l("Record stone usage", "ქვის ხარჯის აღრიცხვა")}
                  >
                    <label className="grid gap-1">
                      {l(
                        "Scan or enter slab code",
                        "დაასკანერეთ ან შეიყვანეთ ფილის კოდი",
                      )}
                      <Input
                        name="slabCode"
                        autoComplete="off"
                        required
                        list="assigned-slabs"
                      />
                      <datalist id="assigned-slabs">
                        {job.reserved.map((s) => (
                          <option key={s.slabCode} value={s.slabCode}>
                            {s.material.name}
                          </option>
                        ))}
                      </datalist>
                    </label>
                    <label className="grid gap-1">
                      {l("Actual area used (m²)", "გამოყენებული ფართობი (მ²)")}
                      <Input
                        name="areaUsedM2"
                        type="number"
                        required
                        min="0.0001"
                        step="0.0001"
                      />
                    </label>
                    <Input
                      name="notes"
                      maxLength={500}
                      placeholder={l(
                        "Notes (optional)",
                        "შენიშვნა (არასავალდებულო)",
                      )}
                      aria-label={l("Usage notes", "ხარჯის შენიშვნა")}
                    />
                  </Command>
                </div>
              )}
            </>
          )}
          {step === "first" &&
            (needUsage ? (
              <p className="text-muted-foreground">
                {issues.usage[ka ? 1 : 0]}
              </p>
            ) : (
              <Command
                {...props}
                action="first"
                label={l("Approve first tile", "პირველი ფილის დამტკიცება")}
              >
                <Confirm
                  name="checked"
                  label={l(
                    "First tile matches the drawing, fit, stone colors and joints.",
                    "პირველი ფილა შეესაბამება ნახაზს, ფორმას, ქვის ფერებსა და ნაკერებს.",
                  )}
                />
              </Command>
            ))}
          {step === "assemble" && (
            <Command
              {...props}
              action="assemble"
              label={l(
                "Finish cutting and start assembly",
                "ჭრის დასრულება და აწყობის დაწყება",
              )}
            >
              <p>
                {l(
                  "Record any remaining stone usage. Unused stock will be released.",
                  "აღრიცხეთ დარჩენილი ხარჯი. გამოუყენებელი მარაგი გათავისუფლდება.",
                )}
              </p>
            </Command>
          )}
          {step === "cure" && (
            <Command
              {...props}
              action="cure"
              label={l("Finish assembly", "აწყობის დასრულება")}
            >
              <label className="grid gap-1">
                {l(
                  "Curing hours (0 for dry assembly)",
                  "გაშრობის საათები (0 მშრალი აწყობისთვის)",
                )}
                <Input
                  name="hours"
                  type="number"
                  required
                  min="0"
                  max="8760"
                  step="0.01"
                />
              </label>
              <Confirm
                name="checked"
                label={l(
                  "Assembly is complete and the required curing time is confirmed.",
                  "აწყობა დასრულებულია და გაშრობის დრო დადასტურებულია.",
                )}
              />
            </Command>
          )}
          {step === "pack" && flow.cureUntil && (
            <CureGate until={flow.cureUntil} ka={ka}>
              <Command
                {...props}
                action="pack"
                label={l("Mark packed and ready", "შეფუთულია და მზადაა")}
              >
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">
                    {l("Accepted tiles", "მიღებული ფილები")}
                    <Input
                      name="accepted"
                      type="number"
                      required
                      min="1"
                      max={job.tileQuantity ?? undefined}
                      placeholder={String(job.tileQuantity)}
                    />
                  </label>
                  <label className="grid gap-1">
                    {l("Recuts", "ხელახლა მოჭრილი")}
                    <Input
                      name="recuts"
                      type="number"
                      min="0"
                      required
                      defaultValue={0}
                    />
                  </label>
                </div>
                <Confirm
                  name="inspected"
                  label={l(
                    "Final fit, finish and count checked. All defects resolved.",
                    "ზომები, ზედაპირი და რაოდენობა შემოწმებულია. ყველა ხარვეზი გამოსწორებულია.",
                  )}
                />
                <Confirm
                  name="packed"
                  label={l(
                    "Tiles packed and labeled.",
                    "ფილები შეფუთულია და ეტიკეტები დატანილია.",
                  )}
                />
              </Command>
            </CureGate>
          )}
          {step === "deliver" && (
            <Command
              {...props}
              action="deliver"
              label={l("Confirm delivery", "მიტანის დადასტურება")}
            />
          )}
          {step === "install" && (
            <Command
              {...props}
              action="install"
              label={l("Confirm installation", "მონტაჟის დადასტურება")}
            />
          )}
          {step === "handover" && (
            <Command
              {...props}
              action="handover"
              label={l(
                "Confirm handover and close",
                "ჩაბარების დადასტურება და დახურვა",
              )}
            />
          )}
        </>
      )}
      {(admin || standalone) && (
        <details className="border-t pt-3">
          <summary className="mb-2 cursor-pointer text-muted-foreground">
            {l("Cancel job", "პროექტის გაუქმება")}
          </summary>
          <Command
            {...props}
            action="cancel"
            label={
              standalone
                ? l("Cancel job", "პროექტის გაუქმება")
                : l("Cancel job and order", "პროექტისა და შეკვეთის გაუქმება")
            }
          >
            <label>
              {l("Reason for cancellation", "გაუქმების მიზეზი")}
              <Input name="reason" required maxLength={500} />
            </label>
          </Command>
        </details>
      )}
    </div>
  );
}
