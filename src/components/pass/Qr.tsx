import "server-only";
import QRCode from "qrcode";
import { siteUrl } from "@/lib/env";
import s from "./pass.module.css";

/** The pass as a QR code, drawn on the server. Dark on white with its quiet edge, because door scanners need both. */
export function Qr({ code }: { code: string }) {
  const { size, data } = QRCode.create(`${siteUrl()}/pass/${code}`, { errorCorrectionLevel: "M" }).modules;
  let path = "";
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y * size + x]) path += `M${x} ${y}h1v1h-1z`;
  return (
    <svg className={s.qr} viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label="QR code for this pass" shapeRendering="crispEdges">
      <path fill="#fff" d={`M-3 -3h${size + 6}v${size + 6}h-${size + 6}z`} />
      <path fill="#0c1310" d={path} />
    </svg>
  );
}
