import { z } from "zod";
import { AppError, ConflictError, ForbiddenError } from "@/lib/errors";
import type { JobStatus, WorkflowCommand } from "@/lib/validation/production";

// These facts are recorded once by the workshop. Stage rows remain the timed
// history, including any stages already recorded before this flow was added.
const workflowSchema = z.object({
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
    if (job.orderId || job.quoteId) {
      if (
        (job.tileQuantity !== null && input.tileQuantity !== undefined) ||
        (job.patternId !== null && input.patternId !== undefined)
      )
        block("mismatch");
    }
    if (
      !(input.tileQuantity ?? job.tileQuantity) ||
      !(input.patternId ?? job.patternId)
    )
      block("mismatch");
  }
  if (input.action === "pack") {
    if (!flow.cureUntil || !(Date.parse(flow.cureUntil) <= now.getTime()))
      block("cure");
    if (input.accepted !== job.tileQuantity) block("count");
  }
}
