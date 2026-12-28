export type Stage = "to_ask" | "asked" | "talking" | "agreed" | "done" | "declined";
/** In the order a sponsor moves through them. */
export const stageName: Record<Stage, string> = { to_ask: "To ask", asked: "Asked, no answer yet", talking: "Talking", agreed: "Agreed", done: "Finished", declined: "Said no" };
export const isStage = (value: string): value is Stage => Object.hasOwn(stageName, value);
export const stageOptions = Object.entries(stageName).map(([value, label]) => ({ value, label }));

/** "25,000" or "₹25000.50" as paise. null when it isn't an amount. */
export function toPaise(typed: string) {
  const plain = typed.replace(/[₹,\s]/g, "");
  return /^\d{1,9}(\.\d{1,2})?$/.test(plain) ? Math.round(Number(plain) * 100) : null;
}
export const keptPrivate = "Only the president and vice president see this. Nothing here ever appears on the public site.";
