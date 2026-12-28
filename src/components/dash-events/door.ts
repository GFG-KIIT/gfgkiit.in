/** What the phone at the door asks, and what it hears back. Shared by the scanner and its route. */
export type Ask =
  | { event: string; do: "scan"; code: string }
  /** Someone found by name. The row's id, so no pass code ever leaves the server. */
  | { event: string; do: "in"; id: string }
  | { event: string; do: "undo"; id: string }
  | { event: string; do: "find"; name: string };

export type Found = { id: string; name: string; about: string; status: "going" | "waitlist" | "cancelled"; in: string | null };
export type Answer = {
  result: "ok" | "already" | "waitlist" | "cancelled" | "wrong_event" | "unknown" | "undone";
  id?: string;
  name?: string;
  /** Year, branch and team in one line, to tell two people with the same name apart. */
  about?: string;
  /** "6:42 pm", when they were let in. */
  at?: string;
  /** How long ago that was. */
  secondsAgo?: number;
  /** The other event's name, when this person may know it. */
  other?: string;
  inside: number;
  going: number;
};

/** The code from a pass: the whole address in the QR, or the code by itself. Null for any other QR. */
export function passCode(text: string) {
  const clean = text.trim();
  return (clean.match(/\/pass\/([0-9a-f]{32})(?=$|[/?#])/i) ?? clean.match(/^([0-9a-f]{32})$/i))?.[1].toLowerCase() ?? null;
}
