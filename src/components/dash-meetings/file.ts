import "server-only";
import { randomUUID } from "node:crypto";
import { putFile } from "@/lib/storage";
import { kinds, refuse, type Kind } from "./limits";

export type Read = { bytes: Buffer; kind: Kind; /** The file's own name, made safe to show and to download as. */ name: string };

/** Checks what the file really is, whatever its name says. Nothing is opened or unpacked, and it only ever leaves again as a download. */
export async function readMinutesFile(file: File): Promise<Read | string> {
  const first = refuse(file);
  if (typeof first === "string") return first;
  const { kind } = first, bytes = Buffer.from(await file.arrayBuffer());
  if (kind === "pdf" && bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return "That isn't really a PDF. Export it again and try once more.";
  if (kind === "docx") {
    // A .docx is a zip. The names of what's inside aren't packed, so they can be read as they are.
    if (bytes.length < 4 || bytes.readUInt32BE(0) !== 0x504b0304 || !bytes.includes("word/document.xml") || !bytes.includes("[Content_Types].xml")) return "That isn't really a Word file. Save it as .docx again, or as a PDF.";
    if (bytes.includes("vbaProject.bin")) return "That Word file has macros in it, which can harm whoever opens it. Save it as a PDF instead.";
  }
  if (kind === "txt") {
    try {
      if (new TextDecoder("utf-8", { fatal: true }).decode(bytes).includes("\0")) throw new Error();
    } catch {
      return "That isn't plain text. Save it as UTF-8 text, or send a PDF.";
    }
  }
  // Letters from any language stay. What could break a path, a header or a line doesn't.
  const base = file.name.replace(/\.[^.]*$/, "").normalize("NFC").replace(/[^\p{L}\p{M}\p{N} ._()&+-]/gu, " ").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "").slice(0, 90).trim();
  return { bytes, kind, name: `${base || "minutes"}.${kind}` };
}
/** Permission is checked before this. In the meeting's own folder, which the database insists on. */
export const storeMinutesFile = (meeting: string, file: Read) => putFile("minutes", `${meeting}/${randomUUID()}.${file.kind}`, file.bytes, kinds[file.kind].type);
