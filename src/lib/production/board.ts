import { phase, type Step } from "./workflow";

export const lanes = [
  "work",
  "hold",
  "ready",
  "completed",
  "cancelled",
] as const;
export type Lane = (typeof lanes)[number];
export type Hold = "design" | "approval" | "stock" | "mismatch" | "paused";
export type State = {
  step: Step;
  hold: Hold | null;
  until: string | null;
  needsUsage: boolean;
};
export function laneOf({ step, hold }: State): Lane {
  if (step === "cancelled" || step === "completed") return step;
  if (hold) return "hold";
  return phase(step) === 4 ? "ready" : "work";
}
// The next command may be "pack" hours before curing actually ends.
export function stageOf({ step, until }: State, now: number) {
  if (step === "pack" && until && Date.parse(until) > now) return 2;
  if (step === "completed") return 5;
  if (step === "cut") return 1;
  return phase(step);
}

export const names = (ka: boolean) =>
  ka
    ? ["მომზადება", "CNC ჭრა", "აწყობა", "შემოწმება", "ჩაბარება"]
    : ["Preparation", "CNC cutting", "Assembly", "Inspection", "Handover"];
export const instructions = (ka: boolean) =>
  ka
    ? [
        "შეამოწმეთ დამტკიცებული ნახაზი, ქვა, შაბლონები და CAM ფაილი.",
        "აღრიცხეთ ქვის ხარჯი და შეამოწმეთ პირველი ფილა სერიის გაგრძელებამდე.",
        "დაასრულეთ აწყობა და მიუთითეთ წებოს გაშრობის დრო.",
        "შეამოწმეთ ხარისხი, დაითვალეთ მიღებული ფილები და შეფუთეთ.",
        "საჭიროების შემთხვევაში დაადასტურეთ მიტანა და მონტაჟი. შემდეგ დახურეთ პროექტი.",
      ]
    : [
        "Check the approved drawing, stone, templates and CAM file.",
        "Log stone usage and check the first tile before continuing the batch.",
        "Finish assembly and record the time needed for curing.",
        "Check the finish, count the accepted tiles and pack them.",
        "Confirm any required delivery and installation, then close the job.",
      ];
export function nextLabel(state: State, now: number, ka: boolean) {
  const l = (en: string, geo: string) => (ka ? geo : en);
  const { hold, step, needsUsage, until } = state;
  if (step === "completed") return l("Completed", "დასრულებული");
  if (step === "cancelled") return l("Cancelled", "გაუქმებული");
  if (hold === "approval")
    return l("Revision awaiting approval", "ცვლილება ელოდება დამტკიცებას");
  if (hold === "design")
    return l("Link a design before cutting", "ჭრამდე მიაბით დიზაინი");
  if (hold === "stock")
    return l("Insufficient reserved stone", "დაჯავშნილი ქვა არასაკმარისია");
  if (hold === "mismatch")
    return l("Check approved version", "შეამოწმეთ დამტკიცებული ვერსია");
  if (hold === "paused") return l("Cutting paused", "ჭრა შეჩერებულია");
  if (step === "pack" && until && Date.parse(until) > now)
    return (
      l("Curing", "გაშრობა") +
      " · " +
      duration(Math.ceil((Date.parse(until) - now) / 60000), ka)
    );
  if (step === "first" && needsUsage)
    return l("Record stone usage", "ქვის ხარჯის აღრიცხვა");
  return {
    prepare: l("Verify drawing and stone", "ნახაზისა და ქვის შემოწმება"),
    cut: l("Start CNC cutting", "CNC ჭრის დაწყება"),
    resume: l("Resume cutting", "ჭრის გაგრძელება"),
    first: l("Check first tile", "პირველი ფილის შემოწმება"),
    assemble: l("Start assembly", "აწყობის დაწყება"),
    cure: l("Finish assembly", "აწყობის დასრულება"),
    pack: l("Inspect and pack", "შემოწმება და შეფუთვა"),
    deliver: l("Confirm delivery", "მიტანის დადასტურება"),
    install: l("Confirm installation", "მონტაჟის დადასტურება"),
    handover: l("Confirm handover", "ჩაბარების დადასტურება"),
  }[step];
}
// A fixed numeric format avoids different Georgian locale support on server and browser.
export function workshopDate(iso: string, withTime = false) {
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tbilisi",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime
      ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const }
      : {}),
  }).formatToParts(new Date(iso));
  const values = Object.fromEntries(date.map((p) => [p.type, p.value]));
  return (
    [values.day, values.month, values.year].join(".") +
    (withTime ? " · " + values.hour + ":" + values.minute : "")
  );
}
export function duration(minutes: number, ka: boolean) {
  const h = Math.floor(minutes / 60),
    m = minutes % 60;
  return [
    h ? h + (ka ? " სთ" : "h") : "",
    m || !h ? m + (ka ? " წთ" : "m") : "",
  ]
    .filter(Boolean)
    .join(" ");
}
export function matchesJob(
  row: {
    jobNumber: string;
    order: string | null;
    design: string | null;
    code: string | null;
  },
  query: string,
) {
  const text = [row.jobNumber, row.order, row.design, row.code]
    .join(" ")
    .toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((s) => text.includes(s));
}
export const groups = [
  ["TEMPLATES", "MATERIALS", "SIZE_DXF_ADJUST"],
  ["CUTTING"],
  ["ASSEMBLY", "GLUE_CURING"],
  ["PACKAGING"],
  ["DELIVERY", "INSTALLATION"],
];
