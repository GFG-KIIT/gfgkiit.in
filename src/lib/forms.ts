/** What the contact and RSVP forms share. Pure, so the browser can import it too. Saving lives beside each form, in its "use server" file. */
export type FormState = {
  /** demo: no database, so nothing was kept. */
  status: "idle" | "invalid" | "demo" | "saved" | "failed";
  /** One message per field name. `form` is about the whole thing. */
  errors: Record<string, string>;
  /** What was typed, so a failed form never comes back empty. */
  values: Record<string, string>;
};
export const idle: FormState = { status: "idle", errors: {}, values: {} };

type Rule = { label: string; required?: boolean; max: number; email?: boolean; /** Someone's name. It goes into mails, so no links. */ person?: boolean; oneOf?: readonly string[] };

export function check(data: FormData, rules: Record<string, Rule>): Pick<FormState, "errors" | "values"> {
  const errors: Record<string, string> = {};
  const values: Record<string, string> = {};
  for (const [name, rule] of Object.entries(rules)) {
    const raw = data.get(name);
    // Browsers send line breaks as two characters and count them as one. Control characters can't be stored at all.
    const value = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim() : "";
    values[name] = value.slice(0, rule.max);
    if (rule.required && !value) errors[name] = `${rule.label} is missing.`;
    else if (value.length > rule.max) errors[name] = `${rule.label} is too long. Keep it under ${rule.max} characters.`;
    else if (value && rule.email && !/^[^\s@,;:<>()"]+@[^\s@,;:<>()"]+\.[^\s@,;:<>()".]{2,}$/.test(value)) errors[name] = "That doesn't look like an email address.";
    else if (value && rule.person && /[@<>\n/\\]|www\.|\.(com|in|net|org|io|co|me|xyz|info|top|site|online|shop|app|dev|ru|cn|ly|gl)\b/i.test(value)) errors[name] = "Just a name here, no links or addresses.";
    else if (value && rule.oneOf && !rule.oneOf.includes(value)) errors[name] = `Pick one of the options for ${rule.label.toLowerCase()}.`;
  }
  return { errors, values };
}

/** Bots fill the hidden "website" field and send faster than anyone can type. `took` is measured in the browser, so a wrong clock doesn't matter, and it's empty without JavaScript. */
export function looksLikeBot(data: FormData) {
  const took = Number(data.get("took") || NaN);
  return Boolean(data.get("website")) || took < 1500;
}
