import { formatLongDate, formatWhen } from "@/lib/content";

export const kinds = ["attended", "won", "spoke", "organised", "volunteered"] as const;
export type Kind = (typeof kinds)[number];
/** What the person did. `did` goes between the name and the event, `short` in lists, `pick` in forms. */
export const kindWords: Record<Kind, { did: string; short: string; pick: string }> = {
  attended: { did: "took part in", short: "Took part", pick: "Took part" },
  won: { did: "won at", short: "Won", pick: "Won something" },
  spoke: { did: "spoke at", short: "Spoke", pick: "Spoke or taught" },
  organised: { did: "helped organise", short: "Organised", pick: "Organised it" },
  volunteered: { did: "volunteered at", short: "Volunteered", pick: "Volunteered" },
};

/** What app.verify_certificate answers with. */
export type Certificate = {
  code: string;
  name: string;
  kind: Kind;
  detail: string | null;
  issuedAt: string;
  revoked: boolean;
  event: { title: string; slug: string; startsAt: string; endsAt: string; precision: "start" | "day" | "month" | "year" | null; venue: string | null };
};

/** "First place at" for winners, whose prize is the point. Everyone else gets the verb, and the detail on a line of its own. */
export const didWords = (c: Certificate) => (c.kind === "won" && c.detail ? `${c.detail} at` : kindWords[c.kind].did);
export const extraWords = (c: Certificate) => (c.kind === "won" ? null : c.detail);
/** For a sentence that starts with the name: "won at Coders Combat, 13 February 2022: First place". */
export const storyWords = (c: Certificate) => `${kindWords[c.kind].did} ${c.event.title}, ${whenWords(c)}${c.detail ? `: ${c.detail}` : ""}`;
export const whenWords = (c: Certificate) => formatWhen({ ...c.event, precision: c.event.precision ?? undefined });
export const issuedWords = (c: Certificate) => formatLongDate(c.issuedAt);

/** Takes what people paste: spaces, dashes, small letters, or the whole link. "" when no code is in there. */
export function tidyCode(typed: string) {
  const last = typed.trim().split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop() ?? "";
  const code = last.replace(/[\s-]/g, "").toUpperCase();
  return /^[0-9A-F]{16}$/.test(code) ? code : "";
}
/** Easier to read out loud: "3F2A 91BC 4D07 E8A1". */
export const showCode = (code: string) => code.replace(/(.{4})(?=.)/g, "$1 ");
/** Names run from "Om" to 80 letters, so the type comes in four sizes. */
export const nameStep = (name: string) => (name.length > 44 ? 3 : name.length > 26 ? 2 : name.length > 15 ? 1 : 0);
/**
 * True when the two font files in print/ have every letter. For a missing one, such as Hindi or Odia, the picture maker
 * would send the name to Google Fonts and still draw boxes. The page and the PDF use the reader's own fonts, so they work for every name.
 */
export const canDraw = (c: Certificate) => /^[ -~\u00a0-\u00ac\u00ae-\u0113\u0116-\u0123\u0126-\u0131\u0134-\u0137\u0139-\u0148\u014a-\u017e\u1e80-\u1e85\u1ef2-\u1ef9\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u20ac]*$/.test(`${c.name}${c.detail ?? ""}${c.event.title}`);
/** A4 on its side. */
export const pictureSize = { width: 2000, height: 1414 };
