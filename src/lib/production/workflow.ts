import { z } from "zod";
import { AppError, ConflictError, ForbiddenError } from "@/lib/errors";
import type { JobStatus, WorkflowCommand } from "@/lib/validation/production";

// These facts are recorded once by the workshop. Stage rows remain the timed
// history, including any stages already recorded before this flow was added.
const designIdentity = z.object({
  id: z.string(),
  version: z.number().int(),
  code: z.string(),
  name: z.string(),
});
export const referenceDrawing = designIdentity.extend({
  box: z
    .tuple([
      z.number(),
      z.number(),
      z.number().positive(),
      z.number().positive(),
    ])
    .optional(),
  parts: z.array(
    z.object({
      key: z.string(),
      count: z.number(),
      paths: z.array(z.string()),
    }),
  ),
  svg: z.string().optional(),
});
export type ReferenceDrawing = z.infer<typeof referenceDrawing>;

const cncFile = z.object({
  slabId: z.string().optional(),
  legacy: z.boolean().optional(),
  quoteId: z.string(),
  materialId: z.string(),
  name: z.string(),
  code: z.string().nullable(),
  width: z.number(),
  height: z.number(),
  mm: z.number(),
  pieces: z.number(),
  area: z.number(),
  gzip: z.string(),
});
export type CncFile = z.infer<typeof cncFile>;
const workflowSchema = z.object({
  cnc: z.array(cncFile).optional(),
  archivedAt: z.string().optional(),
  designRequest: designIdentity
    .extend({ by: z.string(), at: z.string() })
    .optional(),
  linkedDesign: referenceDrawing
    .extend({ by: z.string(), at: z.string() })
    .optional(),
  preparedAt: z.string().optional(),
  preparedQuoteId: z.string().nullable().optional(),
  cam: z.string().optional(),
  templates: z.number().optional(),
  delivery: z.boolean().optional(),
  installation: z.boolean().optional(),
  firstTileAt: z.string().optional(),
  cureUntil: z.string().optional(),
  cureHours: z.number().optional(),
  accepted: z.number().optional(),
  recuts: z.number().optional(),
  packedAt: z.string().optional(),
  deliveredAt: z.string().optional(),
  installedAt: z.string().optional(),
  cancellation: z.string().optional(),
});
export type Workflow = z.infer<typeof workflowSchema>;

export function readWorkflow(value: unknown): Workflow {
  return workflowSchema.parse(value ?? {});
}

type Job = {
  status: JobStatus;
  quoteId: string | null;
  orderId: string | null;
  pendingQuoteId: string | null;
  tileQuantity: number | null;
  patternId: string | null;
};

export function nextStep(status: JobStatus, flow: Workflow) {
  if (status === "COMPLETED") return "completed";
  if (status === "CANCELLED") return "cancelled";
  if (!flow.preparedAt || status === "PLANNED") return "prepare";
  if (status === "STOCK_CONFIRMED") return "cut";
  if (status === "CUTTING_STOPPED") return "resume";
  if (!flow.firstTileAt) return "first";
  if (status === "CUTTING") return "assemble";
  if (!flow.cureUntil) return "cure";
  if (!flow.packedAt) return "pack";
  if (flow.delivery && !flow.deliveredAt) return "deliver";
  if (flow.installation && !flow.installedAt) return "install";
  return "handover";
}
export type Step = ReturnType<typeof nextStep>;

export function phase(step: Step) {
  switch (step) {
    case "cancelled":
      return -1;
    case "prepare":
    case "cut":
      return 0;
    case "resume":
    case "first":
    case "assemble":
      return 1;
    case "cure":
      return 2;
    case "pack":
      return 3;
    default:
      return 4;
  }
}

export const phaseTitles = (ka: boolean) =>
  ka
    ? [
        "მომზადება",
        "წყლის ჭავლით ჭრა",
        "აწყობა და გაშრობა",
        "შემოწმება და შეფუთვა",
      ]
    : [
        "Preparation",
        "Waterjet cutting",
        "Assembly & curing",
        "Inspect & pack",
      ];

export const issues = {
  design: [
    "Link a design before starting or resuming cutting.",
    "ჭრის დაწყებამდე ან გაგრძელებამდე მიაბით დიზაინი.",
  ],
  shortage: [
    "Insufficient reserved stock. Check the slab list and retry.",
    "დაჯავშნილი მასალა საკმარისი არ არის. შეამოწმეთ ფილები და ხელახლა სცადეთ.",
  ],
  material: [
    "Use an available slab assigned to this job.",
    "გამოიყენეთ ამ პროექტისთვის გამოყოფილი ხელმისაწვდომი ფილა.",
  ],
  usage: [
    "Record stone usage for each material first.",
    "ჯერ თითოეული მასალის ხარჯი აღრიცხეთ.",
  ],
  count: [
    "The accepted tile count must match the approved quantity.",
    "მიღებული ფილების რაოდენობა დამტკიცებულ რაოდენობას უნდა ემთხვეოდეს.",
  ],
  cure: [
    "Wait for the recorded curing time to finish.",
    "დაელოდეთ გაშრობის მითითებული დროის დასრულებას.",
  ],
  mismatch: [
    "The job differs from the approved quote. Request a revision.",
    "პროექტი განსხვავდება დამტკიცებული შეთავაზებისგან. მოითხოვეთ ცვლილება.",
  ],
} as const;

export function block(issue: keyof typeof issues): never {
  throw new AppError(
    "VALIDATION_ERROR",
    "production.invalidTransition",
    422,
    issue,
  );
}

export function checkCommand(
  job: Job,
  flow: Workflow,
  input: WorkflowCommand,
  admin: boolean,
  now: Date,
) {
  const step = nextStep(job.status, flow);
  if (job.pendingQuoteId || step === "completed" || step === "cancelled")
    throw new ConflictError();
  if (input.action === "cancel") {
    if ((job.orderId || job.quoteId) && !admin) throw new ForbiddenError();
    return;
  }
  if (step !== "prepare" && flow.preparedQuoteId !== job.quoteId)
    block("mismatch");
  const extra =
    (input.action === "reserve" &&
      ["prepare", "cut", "resume"].includes(step)) ||
    (job.status === "CUTTING" &&
      step !== "prepare" &&
      (input.action === "pause" || input.action === "consume"));
  if (input.action !== step && !extra) {
    throw new AppError("VALIDATION_ERROR", "production.invalidStageOrder", 422);
  }
  if (input.action === "prepare") {
    // Only the versioned admin review may change a job's design.
    if (!job.patternId || flow.designRequest || input.patternId !== undefined)
      block("mismatch");
    if (
      (job.orderId || job.quoteId) &&
      job.tileQuantity !== null &&
      input.tileQuantity !== undefined
    )
      block("mismatch");
    if (!(input.tileQuantity ?? job.tileQuantity)) block("mismatch");
  }
  if (!job.patternId && (input.action === "cut" || input.action === "resume"))
    block("design");
  if (input.action === "pack") {
    if (!flow.cureUntil || !(Date.parse(flow.cureUntil) <= now.getTime()))
      block("cure");
    if (input.accepted !== job.tileQuantity) block("count");
  }
}

// Never patch or fall back from a Studio quote, even if its snapshot is invalid.
export function allowsReferenceDesign(
  job: {
    patternId: string | null;
    pendingQuoteId: string | null;
    quoteId: string | null;
    order: { quoteId: string | null } | null;
  },
  quote: { calculationInput: unknown } | null,
) {
  if (job.pendingQuoteId || (job.order && job.quoteId !== job.order.quoteId))
    return false;
  if (!job.quoteId) return true;
  if (!quote) return false;
  const input = quote.calculationInput as {
    studio?: unknown;
    design?: { parts?: unknown; svg?: unknown };
    svg?: unknown;
    geometry?: { svg?: unknown };
  } | null;
  return !(
    input?.studio ||
    input?.design?.parts ||
    input?.design?.svg ||
    input?.svg ||
    input?.geometry?.svg
  );
}

export function linkable(
  job: Parameters<typeof allowsReferenceDesign>[0],
  quote: Parameters<typeof allowsReferenceDesign>[1],
) {
  return !job.patternId && allowsReferenceDesign(job, quote);
}
