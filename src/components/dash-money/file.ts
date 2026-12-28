import "server-only";
import { randomUUID } from "node:crypto";
import { readImage } from "@/lib/images";
import { putFile } from "@/lib/storage";

const MAX = 4_000_000;
/** Checks what the file really is, whatever its name says. A picture is drawn again; a PDF is kept as it came, and only ever sent back as a download. */
export async function readBill(file: File): Promise<{ bytes: Buffer; type: string; name: string } | string> {
  if (file.size > MAX) return "That file is over 4 MB. Take a photo of the bill instead.";
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") return { bytes, type: "application/pdf", name: `${randomUUID()}.pdf` };
  const image = await readImage(file, 1800);
  return image ? { bytes: image.bytes, type: image.type, name: image.name } : "We couldn't open that. Use a photo (JPG, PNG or WebP) or a PDF.";
}
/** Permission is checked before this. Returns the path to keep on the bill. */
export const storeBill = (file: { bytes: Buffer; type: string; name: string }) => putFile("bills", `${new Date().getUTCFullYear()}/${file.name}`, file.bytes, file.type);
