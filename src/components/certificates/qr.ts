import "server-only";
import QRCode from "qrcode";

/** A QR code as one svg path, so the page and the picture draw the same one. `size` counts squares, quiet edge included. */
export function qr(text: string) {
  const { data, size } = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
  const edge = 2;
  let d = "";
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y * size + x]) d += `M${x + edge} ${y + edge}h1v1h-1z`;
  return { d, size: size + edge * 2 };
}
