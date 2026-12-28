import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

const MAX_BYTES = 4_000_000;
/** Re-draws the picture, so a renamed file can't pose as one, and the camera's location data is gone. Returns null when it isn't a picture. */
export async function readImage(file: File, longest: number, square = false) {
  if (!file.size || file.size > MAX_BYTES) return null;
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000, failOn: "error" }).rotate();
    const { data, info } = await image
      .resize(square ? { width: longest, height: longest, fit: "cover", position: "attention" } : { width: longest, height: longest, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return { bytes: data, width: info.width, height: info.height, type: "image/webp", name: `${randomUUID()}.webp` };
  } catch {
    return null;
  }
}
