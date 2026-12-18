"use client";
import { Search } from "lucide-react";
import { useState } from "react";
import { contactMatch, shortId, type Contact } from "@/lib/contact-search";

export function ContactSearch({
  ka,
  value,
  onChange,
  account = false,
}: {
  ka: boolean;
  value: string;
  onChange: (value: string) => void;
  account?: boolean;
}) {
  const label = account
    ? ka
      ? "მომხმარებლის ძებნა"
      : "Search users"
    : ka
      ? "კლიენტის ძებნა"
      : "Search clients";
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
      <span className="flex items-center gap-2">
        <Search aria-hidden size={16} />
        {label}
      </span>
      <input
        type="search"
        className="h-10 w-full min-w-0 rounded-lg border bg-white px-3 text-sm font-normal"
        aria-label={label}
        placeholder={
          ka ? "ID, სახელი, ტელეფონი ან ელფოსტა" : "ID, name, phone or email"
        }
        value={value}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      />
    </label>
  );
}

export function ContactPicker({
  customers,
  ka,
  locked = false,
  value,
  onSelect,
  required = false,
  label,
  onSearching,
}: {
  customers: Contact[];
  ka: boolean;
  locked?: boolean;
  value?: string;
  onSelect?: (id: string) => void;
  required?: boolean;
  label: string;
  onSearching?: (pending: boolean) => void;
}) {
  const [query, search] = useState("");
  const [selection, pick] = useState("");
  const selected = value ?? selection;
  const filtered = customers.filter((c) => contactMatch(c, query));
  function select(id: string) {
    pick(id);
    onSelect?.(id);
  }
  return (
    <div className="grid min-w-0 gap-2">
      {!locked && (
        <ContactSearch
          ka={ka}
          value={query}
          onChange={(q) => {
            search(q);
            select("");
            onSearching?.(!!q.trim());
          }}
        />
      )}
      <label className="grid min-w-0 gap-1 text-sm">
        {label}
        <select
          className="h-10 w-full min-w-0 rounded-lg border bg-white px-2"
          name="customerId"
          value={selected}
          required={required || !!query.trim()}
          disabled={locked}
          onChange={(e) => {
            select(e.target.value);
            search("");
            onSearching?.(false);
          }}
        >
          <option value="">
            {query.trim()
              ? filtered.length
                ? (ka ? "აირჩიეთ კლიენტი" : "Choose a client") +
                  " · " +
                  filtered.length
                : ka
                  ? "კლიენტი ვერ მოიძებნა"
                  : "No client found"
              : "—"}
          </option>
          {filtered.map((c) => (
            <option key={c.id} value={c.id}>
              {c.displayName}
              {c.referenceId !== undefined ? " · ID " + shortId(c) : ""}
              {c.phone ? " · " + c.phone : ""}
            </option>
          ))}
        </select>
      </label>
      {query.trim() && (
        <div
          role="status"
          className="grid max-h-36 gap-1 overflow-y-auto text-sm"
        >
          {filtered.slice(0, 8).map((c) => (
            <button
              key={c.id}
              type="button"
              className="flex flex-wrap items-center justify-between gap-1 rounded-lg border p-2 text-left hover:bg-stone-100"
              onClick={() => {
                select(c.id);
                search("");
                onSearching?.(false);
              }}
            >
              <strong>{c.displayName}</strong>{" "}
              <span>
                ID {shortId(c)} · {c.phone || c.email || c.contactName}
              </span>
            </button>
          ))}
          {!filtered.length &&
            (ka ? "ამ მონაცემებით კლიენტი ვერ მოიძებნა" : "No matching client")}
        </div>
      )}
    </div>
  );
}
