export type Contact = {
  id: string;
  displayName: string;
  referenceId?: string | null;
  phone?: string | null;
  email?: string | null;
  contactName?: string | null;
};
export function shortId(c: Contact) {
  return c.referenceId || c.id.slice(-8).toUpperCase();
}
export function possibleDuplicate(
  c: Contact,
  id: string,
  phone: string,
  email: string,
) {
  const digits = phone.replace(/\D/g, "");
  const existing = c.phone?.replace(/\D/g, "");
  const code = id.replace(/\s+/g, "").toUpperCase();
  return Boolean(
    (code && (shortId(c) === code || c.id.toUpperCase() === code)) ||
    (email.trim() && email.trim().toLowerCase() === c.email?.toLowerCase()) ||
    (digits.length >= 7 &&
      existing &&
      (digits === existing ||
        (digits.length >= 9 && digits.slice(-9) === existing.slice(-9)))),
  );
}
export function contactMatch(c: Contact, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const compact = needle.replace(/\s+/g, "");
  if ([c.id, c.referenceId].some((v) => v?.toLowerCase().includes(compact)))
    return true;
  if (/^[+()\d\s.-]+$/.test(needle)) {
    const digits = needle.replace(/\D/g, "");
    if (digits && c.phone?.replace(/\D/g, "").includes(digits)) return true;
  }
  const text = [
    c.displayName,
    c.email,
    c.contactName,
    c.phone,
    c.referenceId,
    c.id,
  ]
    .join(" ")
    .toLowerCase();
  return needle.split(/\s+/).every((token) => text.includes(token));
}
