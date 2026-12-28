/** What every dashboard and account action answers with. Safe to import from client and server. */
export type ActionState = {
  status: "idle" | "ok" | "error";
  /** One plain sentence. Say what happened, or what to do next. */
  message?: string;
  /** One message per field name. */
  errors: Record<string, string>;
  /** What was typed, so a failed form never comes back empty. */
  values: Record<string, string>;
  /** Anything small the form needs back, such as a new id. Never private data the viewer may not see. */
  data?: Record<string, string | number | boolean | null>;
};
export const idleAction: ActionState = { status: "idle", errors: {}, values: {} };
export const ok = (message: string, data?: ActionState["data"]): ActionState => ({ status: "ok", message, errors: {}, values: {}, data });
export const failed = (message: string, values: Record<string, string> = {}, errors: Record<string, string> = {}): ActionState => ({ status: "error", message, errors, values });
export type Action = (last: ActionState, data: FormData) => Promise<ActionState>;
