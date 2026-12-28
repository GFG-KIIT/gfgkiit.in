/** Money is whole paise, always. Decimal numbers like 0.1 can't be stored exactly, so they never touch an amount. */

/** "1,25,000.50" becomes 12500050. Null when it isn't a plain amount. */
export function toPaise(typed: string): number | null {
  const text = typed.replace(/^\s*(₹|rs\.?|inr)\s*/i, "").replace(/\s|\/-$/g, "");
  const match = /^(\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const rupees = match[1].replaceAll(",", "");
  // Ten crore. Anything longer is a slipped finger.
  return rupees.replace(/^0+/, "").length > 9 ? null : Number(rupees) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
/** 12500050 becomes "125000.50", for a field or a spreadsheet. */
export function fromPaise(paise: number | string) {
  const digits = String(paise).padStart(3, "0");
  return `${digits.slice(0, -2)}${digits.endsWith("00") ? "" : `.${digits.slice(-2)}`}`;
}
/** Today in India, as a date field wants it. */
export const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
/** A real day from 2020 on, and not one that hasn't happened yet. */
export const goodDay = (day: string) => /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day) && day >= "2020-01-01" && day <= today();

export const billStates = { to_pay_back: "To pay back", paid_back: "Paid back", not_needed: "Nothing to pay back" } as const;
export type BillState = keyof typeof billStates;
