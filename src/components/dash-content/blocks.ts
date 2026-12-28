import type { Goal, Product } from "@/content/types";

/** The home page says "three promises" and lays the numbers out in four columns, so the counts are fixed. */
export const GOALS = 3, NUMBERS = 4;
export const goalLimits = { title: 60, line: 200, proof: 120 };
export const numberLimits = { value: 12, label: 30 };
type Figure = Product["numbers"][number];

/** Exactly these words for every item, none empty, none too long. Anything else is no block at all. */
function read<Name extends string>(value: unknown, count: number, limits: Record<Name, number>): Record<Name, string>[] | null {
  if (!Array.isArray(value) || value.length !== count) return null;
  const names = Object.keys(limits) as Name[];
  const clean = value.map((item: unknown) => {
    if (typeof item !== "object" || item === null) return null;
    const words = names.map((name) => [name, (item as Record<string, unknown>)[name]] as const);
    return words.every(([name, v]) => typeof v === "string" && v.trim() && v.length <= limits[name]) ? (Object.fromEntries(words) as Record<Name, string>) : null;
  });
  return clean.every((item) => item !== null) ? clean : null;
}
/** Used before saving, and safe to use again when reading for the home page. */
export const readGoals = (value: unknown): Goal[] | null => read(value, GOALS, goalLimits);
export const readNumbers = (value: unknown): Figure[] | null => read(value, NUMBERS, numberLimits);
