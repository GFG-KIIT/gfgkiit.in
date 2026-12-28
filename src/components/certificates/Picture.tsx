import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { site } from "@/lib/content";
import { certificateUrl, plainUrl } from "./check";
import { qr } from "./qr";
import { didWords, extraWords, issuedWords, nameStep, pictureSize, showCode, whenWords, type Certificate } from "./words";

/** One hundredth of the width, the same unit as in sheet.module.css. */
const u = (n: number) => (pictureSize.width / 100) * n;
const ink = "#0c1310", quiet = "#434f49", bottle = "#0b4a2b", line = "rgba(12, 19, 16, 0.16)";

const load = async () => {
  const from = join(process.cwd(), "src/components/certificates/print");
  const [text, display, mark] = await Promise.all([readFile(join(from, "text.otf")), readFile(join(from, "display.otf")), readFile(join(from, "mark.webp"))]);
  return { text, display, mark: `data:image/png;base64,${(await sharp(mark).png().toBuffer()).toString("base64")}` };
};
let parts: ReturnType<typeof load> | undefined;

/** The certificate as a PNG, for sharing. Sheet.tsx draws the same thing for the page and for paper: change both. */
export async function picture(c: Certificate, headers: Record<string, string>) {
  const { text, display, mark } = await (parts ??= load().catch((error) => { parts = undefined; throw error; }));
  const url = certificateUrl(c.code), code = qr(url);
  const qrSvg = `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${code.size} ${code.size}" shape-rendering="crispEdges"><path d="${code.d}" fill="${ink}"/></svg>`).toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", padding: u(1.05), backgroundImage: "linear-gradient(168deg, #59635e, #eef2f0 9%, #aab4ae 16%, #2c3530 25%, #18201c 29%, #7d8983 38%, #f6f9f7 47%, #8a958f 56%, #303a35 66%, #dfe6e2 78%, #6d7872 88%, #202824 100%)", fontFamily: "Text", color: ink }}>
        <div style={{ flex: 1, position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: `${u(5.4)}px ${u(6)}px`, borderRadius: u(1.6), overflow: "hidden", backgroundImage: "linear-gradient(160deg, #ffffff 20%, #f3f7f5 62%, #dfe7e3)" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mark} alt="" width={u(35)} height={u(35) * (636 / 1228)} style={{ position: "absolute", top: u(5.4), right: u(6) }} />
          <div style={{ display: "flex", flexDirection: "column", fontSize: u(1.6), color: quiet }}>
            <div style={{ fontFamily: "Display", fontSize: u(2.5), color: ink, marginBottom: u(0.4) }}>{site.name}</div>
            {`${site.longName}, ${site.place}`}
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "flex-end", paddingBottom: u(4.2) }}>
            <div style={{ fontFamily: "Display", fontSize: u([8, 6.3, 4.7, 3.7][nameStep(c.name)]), lineHeight: 1.02, letterSpacing: "-0.04em", wordBreak: "break-word" }}>{c.name}</div>
            <div style={{ fontSize: u(2.1), color: quiet, marginTop: u(1.8) }}>{didWords(c)}</div>
            <div style={{ fontFamily: "Display", fontSize: u(c.event.title.length > 34 ? 2.7 : 3.7), lineHeight: 1.12, letterSpacing: "-0.03em", color: bottle, marginTop: u(0.5), wordBreak: "break-word" }}>{c.event.title}</div>
            {[extraWords(c), whenWords(c)].map((words) => words && <div key={words} style={{ fontSize: u(2.1), lineHeight: 1.3, marginTop: u(0.6) }}>{words}</div>)}
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: u(4) }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: u(0.5), paddingTop: u(1.5), borderTop: `2px solid ${line}`, fontSize: u(1.42), color: quiet }}>
              <div style={{ display: "flex" }}>{`Issued ${issuedWords(c)} by the student chapter, not by KIIT University or GeeksforGeeks.`}</div>
              <div style={{ display: "flex", gap: u(0.5) }}>
                Check it at
                <span style={{ color: ink }}>{plainUrl(url).replace(c.code, "")}</span>
                <span style={{ color: ink }}>{showCode(c.code)}</span>
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrSvg} alt="" width={u(11)} height={u(11)} style={{ background: "#fff", borderRadius: u(1), border: `2px solid ${line}` }} />
          </div>
        </div>
      </div>
    ),
    {
      ...pictureSize,
      fonts: [{ name: "Text", data: text, weight: 400, style: "normal" }, { name: "Display", data: display, weight: 400, style: "normal" }],
      headers,
    },
  );
}
