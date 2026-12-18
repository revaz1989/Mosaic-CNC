import { it, expect } from "vitest";
import { contactMatch, shortId, possibleDuplicate } from "./contact-search";
import { createCustomerSchema } from "./validation/crm";
const c = {
  id: "cmABCDEF123456",
  referenceId: "PD-0042",
  displayName: "Test Stone",
  phone: "+995 (555) 12-34-56",
  email: "client@example.test",
  contactName: "გიორგი",
};
it.each([
  "ABCDEF123456",
  "ef123456",
  "pd-0042",
  "PD- 0042",
  "555123456",
  "995 555 12-34-56",
  "CLIENT@EXAMPLE",
  "გიორგი",
  "stone Test",
])("matches existing records with %s", (q) =>
  expect(contactMatch(c, q)).toBe(true),
);
it("falls back to a short searchable system ID", () => {
  const old = { ...c, referenceId: null };
  expect(contactMatch(old, shortId(old))).toBe(true);
  expect(contactMatch(old, "other")).toBe(false);
});
it("warns about exact duplicates while ignoring missing values", () => {
  expect(possibleDuplicate(c, "", "555123456", "")).toBe(true);
  expect(possibleDuplicate(c, "", "", "Client@example.test")).toBe(true);
  expect(possibleDuplicate(c, "pd- 0042", "", "")).toBe(true);
  expect(possibleDuplicate(c, "", "", "")).toBe(false);
});
it("normalizes optional IDs, preserving leading zeros", () => {
  expect(
    createCustomerSchema.parse({
      displayName: "Client",
      referenceId: " 001 a ",
    }).referenceId,
  ).toBe("001A");
  expect(
    createCustomerSchema.safeParse({ displayName: "Client" }).success,
  ).toBe(true);
});
