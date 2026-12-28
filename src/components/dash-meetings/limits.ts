/** What may be attached to minutes. Said to the person, checked in their browser, and checked again on the server and in the database. */
export const kinds = {
  pdf: { type: "application/pdf", max: 2 * 1024 * 1024, said: "2 MB" },
  docx: { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", max: 2 * 1024 * 1024, said: "2 MB" },
  txt: { type: "text/plain; charset=utf-8", max: 200 * 1024, said: "200 KB" },
} as const;
export type Kind = keyof typeof kinds;
export const accept = ".pdf,.docx,.txt";
export const limitsSaid = "PDF or Word (.docx) up to 2 MB, or plain text up to 200 KB. One file for each meeting.";
/** "84 KB", "1.6 MB". */
export const showSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

const over = (size: number, max: number) => (showSize(size) === showSize(max) ? "just over that" : showSize(size));

/** What the name and the size say already. The content is looked at on the server. */
export function refuse({ name, size }: { name: string; size: number }): { kind: Kind } | string {
  const end = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? "";
  if (end === "doc") return "That's the old Word format. In Word, use Save As and pick .docx or PDF.";
  if (!Object.hasOwn(kinds, end)) return "Use a PDF, a Word file (.docx) or a plain text file (.txt).";
  const kind = end as Kind;
  if (!size) return "That file is empty.";
  return size > kinds[kind].max ? `The most is ${kinds[kind].said}, and that file is ${over(size, kinds[kind].max)}. ${kind === "txt" ? "Send it as a PDF instead." : "Take the pictures out, or export it as a smaller PDF."}` : { kind };
}
