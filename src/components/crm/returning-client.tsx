"use client";
import { useState } from "react";
import { contactMatch, shortId, type Contact } from "@/lib/contact-search";
import { Link } from "@/i18n/navigation";
import { ContactSearch } from "./contact-search";
export function ReturningClient({
  customers,
  ka,
}: {
  customers: Contact[];
  ka: boolean;
}) {
  const [query, search] = useState("");
  const found = customers.filter((c) => contactMatch(c, query));
  return (
    <section className="grid gap-2 rounded-xl border bg-stone-50 p-4">
      <ContactSearch ka={ka} value={query} onChange={search} />
      {query.trim() ? (
        found.length ? (
          found.slice(0, 8).map((c) => (
            <Link
              key={c.id}
              className="rounded-md bg-white p-2 text-sm underline"
              href={"/customers/" + c.id}
            >
              {c.displayName} · ID {shortId(c)} · {c.phone || c.email}
            </Link>
          ))
        ) : (
          <p className="text-sm">
            {ka ? "კლიენტი ვერ მოიძებნა" : "No client found"}
          </p>
        )
      ) : (
        <p className="text-sm">
          {ka
            ? "თუ კლიენტი უკვე რეგისტრირებულია, გახსენით მისი ბარათი და შექმენით ახალი შეთავაზება."
            : "For returning clients, open the existing record to start a new quote."}
        </p>
      )}
    </section>
  );
}
