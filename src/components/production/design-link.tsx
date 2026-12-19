"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check, FileSearch, Link2, Send, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { designLinkAction } from "@/server/actions/production";
import type { ReferenceDrawing } from "@/lib/production/workflow";

export function ReferenceImage({ drawing }: { drawing: ReferenceDrawing }) {
  return (
    <div className="flex h-48 items-center justify-center rounded-lg border bg-[#f5f2ec] p-4">
      <svg
        role="img"
        aria-label={drawing.name}
        className="h-full w-full"
        viewBox={drawing.box?.join(" ")}
      >
        {drawing.svg ? (
          <image
            width="100%"
            height="100%"
            href={
              "data:image/svg+xml;charset=utf-8," +
              encodeURIComponent(drawing.svg)
            }
          />
        ) : (
          drawing.parts.map((part, i) => (
            <path
              key={i}
              fillRule="evenodd"
              d={part.paths.join(" ")}
              fill={["#637e77", "#b19773", "#d7d0c0"][i % 3]}
              stroke="white"
              vectorEffect="non-scaling-stroke"
            />
          ))
        )}
      </svg>
    </div>
  );
}

type Picked = Pick<ReferenceDrawing, "id" | "version" | "name" | "code">;
export function DesignLink({
  jobId,
  version,
  number,
  options,
  request,
  admin,
  ka,
}: {
  jobId: string;
  version: number;
  number: string;
  options: ReferenceDrawing[];
  request: Picked | null;
  admin: boolean;
  ka: boolean;
}) {
  const l = (en: string, geo: string) => (ka ? geo : en);
  const t = useTranslations();
  const [search, filter] = useState("");
  const [selected, select] = useState(request?.id ?? "");
  const [checked, check] = useState(false);
  const [pending, run] = useTransition();
  const [error, fail] = useState("");
  const available = options.filter((d) =>
    (d.code + " " + d.name).toLowerCase().includes(search.toLowerCase().trim()),
  );
  const drawing = available.find(
    (d) => d.id === selected && (!request || request.version === d.version),
  );
  const target = request ?? drawing;
  const review = l("Review design request", "დიზაინის მოთხოვნის განხილვა");
  function submit(action: "reject" | "approve" | "request") {
    if (!target || pending || (action === "approve" && (!checked || !drawing)))
      return;
    const data = {
      jobId,
      version,
      patternId: target.id,
      patternVersion: target.version,
    };
    fail("");
    run(async () => {
      const result = await designLinkAction(
        action === "approve"
          ? { ...data, action, confirmed: true }
          : { ...data, action },
      );
      if (result.error) {
        fail(t(result.error));
        return;
      }
      toast.success(
        action === "approve"
          ? l("Design linked", "დიზაინი მიება პროექტს")
          : action === "reject"
            ? l("Request declined", "მოთხოვნა უარყოფილია")
            : l(
                "Sent for administrator approval",
                "გაიგზავნა ადმინისტრატორთან",
              ),
      );
    });
  }
  return (
    <section
      className="no-print grid min-w-0 gap-3 text-sm"
      aria-label={l("Link design", "დიზაინის მიბმა")}
    >
      <h3 className="flex items-center gap-2 font-semibold">
        <Link2 size={17} />
        {request
          ? admin
            ? review
            : l(
                "Awaiting administrator approval",
                "ელოდება ადმინისტრატორის დასტურს",
              )
          : l("Link design", "დიზაინის მიბმა")}
      </h3>
      {!request && (
        <>
          <label className="relative min-w-0">
            <FileSearch className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              type="search"
              placeholder={l(
                "Search by name or code",
                "ძებნა სახელით ან კოდით",
              )}
              aria-label={l("Search designs", "დიზაინის ძებნა")}
              value={search}
              disabled={pending}
              onChange={(e) => {
                filter(e.target.value);
                select("");
                check(false);
              }}
            />
          </label>
          <select
            className="h-10 w-full min-w-0 rounded-md border bg-background px-2"
            aria-label={l("Choose design", "აირჩიეთ დიზაინი")}
            disabled={pending || !available.length}
            value={selected}
            onChange={(e) => {
              select(e.target.value);
              check(false);
            }}
          >
            <option value="">
              {available.length
                ? l("Choose design", "აირჩიეთ დიზაინი")
                : l("No matching drawings", "ნახაზი ვერ მოიძებნა")}
            </option>
            {available.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} · {d.name} · v{d.version}
              </option>
            ))}
          </select>
        </>
      )}
      {target && (
        <strong className="break-words">
          {target.code} · {target.name} · v{target.version}
        </strong>
      )}
      {drawing ? (
        <ReferenceImage drawing={drawing} />
      ) : request ? (
        <p role="alert">
          {l(
            "Drawing changed or unavailable. Decline this request and select it again.",
            "ნახაზი შეიცვალა ან აღარ არის ხელმისაწვდომი. უარყავით მოთხოვნა და თავიდან აირჩიეთ დიზაინი.",
          )}
        </p>
      ) : null}
      <p className="text-muted-foreground">
        {l(
          "Reference drawing only. The offer, price, production stages and stock stay unchanged.",
          "ნახაზი საორიენტაციოა. შეთავაზება, ფასი, წარმოების ეტაპები და მარაგი უცვლელი დარჩება.",
        )}
      </p>
      {drawing && admin && (
        <label className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3">
          <input
            className="mt-0.5 size-4 shrink-0 accent-primary"
            type="checkbox"
            disabled={pending}
            checked={checked}
            onChange={(e) => check(e.target.checked)}
          />
          <span>
            {l(
              "I verified this drawing for",
              "ნახაზი გადავამოწმე პროექტისთვის",
            )}{" "}
            <b>{number}</b>
          </span>
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {admin && drawing && (
          <Button
            type="button"
            disabled={!checked || pending}
            onClick={() => submit("approve")}
            title={l(
              "Attach the reviewed drawing to this project",
              "გადამოწმებული ნახაზის პროექტზე მიბმა",
            )}
          >
            <ShieldCheck />
            {l("Confirm link", "მიბმის დადასტურება")}
          </Button>
        )}
        {admin && request && (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => submit("reject")}
            title={l(
              "Clear this suggestion without changing the job",
              "მოთხოვნის მოხსნა პროექტის შეუცვლელად",
            )}
          >
            <X />
            {l("Decline", "უარყოფა")}
          </Button>
        )}
        {!admin && !request && (
          <Button
            type="button"
            disabled={!drawing || pending}
            onClick={() => submit("request")}
            title={l(
              "Send to the administrator for review",
              "გადაუგზავნეთ ადმინისტრატორს განსახილველად",
            )}
          >
            <Send />
            {l("Request approval", "დადასტურების მოთხოვნა")}
          </Button>
        )}
        {!admin && request && (
          <span className="flex items-center gap-1">
            <Check size={16} />
            {l("Request sent", "მოთხოვნა გაგზავნილია")}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
