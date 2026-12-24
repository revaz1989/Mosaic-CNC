"use client";
import { useActionState, useState, useId } from "react";
import {
  Check,
  CircleCheck,
  CircleX,
  MessageSquareText,
  Send,
  Undo2,
  PencilLine,
  CircleHelp,
} from "lucide-react";
import { replyAction } from "@/server/actions/client-reply";
import { Hint } from "@/components/shared/hint";
import type { ClientReply } from "@/generated/prisma";

const base =
  "inline-flex w-full sm:w-auto min-h-11 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-700 disabled:opacity-60";
const primary = " border-[#394925] bg-[#394925] text-white hover:bg-[#526638]";
const light = " border-stone-300 bg-white text-[#394925] hover:bg-stone-100";
const red = " border-rose-200 bg-white text-rose-800 hover:bg-rose-50";

export function ClientResponse({
  id,
  ka,
  revision,
  preview,
}: {
  preview: boolean;
  id: string;
  ka: boolean;
  revision: number;
}) {
  const [choice, choose] = useState<ClientReply | null>(null);
  const [help, setHelp] = useState(false);
  const helpId = useId();
  const [state, action, pending] = useActionState(replyAction, "idle");
  const items = [
    {
      key: "CONFIRMED",
      label: ka ? "დადასტურება" : "Confirm",
      hint: ka
        ? "ეთანხმებით ამ ვერსიას. საბოლოოდ მას ადმინისტრატორი დაამტკიცებს."
        : "Agree to this version. An administrator must still give final approval.",
      icon: CircleCheck,
      style: primary,
    },
    {
      key: "CHANGES",
      label: ka ? "ცვლილების მოთხოვნა" : "Request changes",
      hint: ka
        ? "მიუთითეთ, რა უნდა შეიცვალოს ფასში, მასალაში ან რაოდენობაში."
        : "Tell us which details to revise, such as materials, quantity or price.",
      icon: PencilLine,
      style: light,
    },
    {
      key: "DECLINED",
      label: ka ? "უარყოფა" : "Decline",
      hint: ka
        ? "უარს ამბობთ ამ ვერსიაზე. არსებული შეკვეთა არ გაუქმდება."
        : "Decline this version. This does not cancel an existing order.",
      icon: CircleX,
      style: red,
    },
  ] as const;
  const item = items.find((i) => i.key === choice);
  const showHelp = ka ? "ღილაკების განმარტება" : "Explain the buttons";
  if (state === "saved")
    return (
      <p
        role="status"
        className="flex items-center gap-2 text-sm font-semibold text-lime-900"
      >
        <Check size={18} />
        {ka ? "პასუხი გაგზავნილია" : "Response sent"}
      </p>
    );
  return (
    <div className="space-y-3 border-t border-stone-200 pt-4 print:hidden">
      {item ? (
        <form
          action={action}
          className="space-y-3 rounded-xl bg-stone-50 p-4 text-sm"
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="reply" value={item.key} />
          <p className="flex items-center gap-2 font-semibold">
            <item.icon size={18} aria-hidden />
            {item.label} · V{revision}
          </p>
          <p>
            {item.hint}{" "}
            {ka
              ? "გაგზავნის შემდეგ ამ ვერსიაზე პასუხს ვეღარ შეცვლით."
              : "Your response cannot be edited after sending."}
          </p>
          <label className="block font-medium">
            <span className="flex items-center gap-2">
              <MessageSquareText size={16} aria-hidden />
              {choice === "CHANGES"
                ? ka
                  ? "რა შევცვალოთ? (სავალდებულო)"
                  : "What should we change? (required)"
                : ka
                  ? "კომენტარი (სურვილისამებრ)"
                  : "Comment (optional)"}
            </span>
            <textarea
              className="mt-2 block min-h-24 w-full resize-y rounded-lg border bg-white p-3 font-normal"
              name="note"
              maxLength={1500}
              required={choice === "CHANGES"}
              readOnly={pending}
              onInput={(e) =>
                e.currentTarget.setCustomValidity(
                  choice === "CHANGES" && !e.currentTarget.value.trim()
                    ? ka
                      ? "აღწერეთ ცვლილება"
                      : "Describe your changes"
                    : "",
                )
              }
            />
          </label>
          {state !== "idle" && (
            <p role="alert" className="text-rose-800">
              {state === "invalid"
                ? ka
                  ? "შეამოწმეთ კომენტარი. მაქსიმუმ 1500 სიმბოლო."
                  : "Check your comment. Maximum 1,500 characters."
                : state === "closed"
                  ? ka
                    ? "პასუხი აღარ მიიღება. განაახლეთ გვერდი."
                    : "This version is no longer open. Refresh the page."
                  : ka
                    ? "პასუხი ვერ გაიგზავნა. სცადეთ თავიდან."
                    : "Could not send your response. Please try again."}
            </p>
          )}
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2">
            <Hint
              text={
                ka
                  ? "გაუგზავნეთ არჩეული პასუხი გუნდს."
                  : "Submit the selected response to the team."
              }
            >
              <button
                disabled={pending}
                className={
                  base +
                  (choice === "DECLINED"
                    ? " border-rose-800 bg-rose-800 text-white"
                    : primary)
                }
                type="submit"
              >
                <Send size={16} aria-hidden />
                {pending
                  ? ka
                    ? "იგზავნება…"
                    : "Sending…"
                  : ka
                    ? "პასუხის გაგზავნა"
                    : "Send response"}
              </button>
            </Hint>
            <Hint
              text={
                ka
                  ? "დაბრუნდით პასუხის გაგზავნის გარეშე."
                  : "Return without sending your response."
              }
            >
              <button
                disabled={pending}
                className={base + light}
                type="button"
                onClick={() => choose(null)}
              >
                <Undo2 size={16} aria-hidden />
                {ka ? "უკან" : "Back"}
              </button>
            </Hint>
          </div>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
            {items.map(({ key, label, hint, icon: Icon, style }) => (
              <Hint text={hint} key={key}>
                <button
                  type="button"
                  aria-disabled={preview}
                  onClick={() => {
                    if (!preview) choose(key);
                  }}
                  className={
                    base + style + (preview ? " cursor-not-allowed" : "")
                  }
                >
                  <Icon size={18} aria-hidden />
                  {label}
                </button>
              </Hint>
            ))}
            <Hint text={showHelp}>
              <button
                type="button"
                className="inline-flex size-11 items-center justify-center rounded-full text-slate-600 hover:bg-stone-100"
                aria-expanded={help}
                aria-controls={helpId}
                aria-label={showHelp}
                onClick={() => setHelp(!help)}
              >
                <CircleHelp size={19} aria-hidden />
              </button>
            </Hint>
          </div>
          <ul
            id={helpId}
            hidden={!help}
            className="space-y-2 rounded-lg bg-stone-50 p-3 text-sm"
          >
            {items.map((i) => (
              <li key={i.key}>
                <strong>{i.label}</strong> · {i.hint}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
