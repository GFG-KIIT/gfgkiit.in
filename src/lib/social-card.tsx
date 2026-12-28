import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { site } from "@/lib/content";
import { LOGO_ARC_WIDTH, LOGO_ARCS, LOGO_BAR, LOGO_BAR_WIDTH, LOGO_BOX } from "@/components/site/Logo";

export const size = { width: 1200, height: 630 };
/** WhatsApp skips pictures over about 600 KB. A PNG of the backdrop is bigger than that, a JPEG is a tenth of it. */
export const contentType = "image/jpeg";

/** The metal is the site's own scene, photographed once. Paths are written out in full so the host packs the files. */
const backdrop = {
  mark: () => readFile(join(process.cwd(), "src/assets/social/mark.jpg")),
  ticket: () => readFile(join(process.cwd(), "src/assets/social/ticket.jpg")),
  frames: () => readFile(join(process.cwd(), "src/assets/social/frames.jpg")),
};
const fonts = () => Promise.all([
  readFile(join(process.cwd(), "src/assets/social/card-display.ttf")),
  readFile(join(process.cwd(), "src/assets/social/card-text.ttf")),
]);

/** Only letters the two font files hold. For anything else the image maker would go and ask the internet. */
const drawable = (text: string) => text.normalize("NFC").replace(/₹\s*/g, "Rs ").replace(/[^\x20-\x7e\xa1-\xff‘’“”–—…]/gu, "").replace(/\s+/g, " ").trim();
/** As big as the title allows. The longest word has to fit on one line of the 524px column, and the whole title in about 330px. */
function titleSize(title: string) {
  const longest = Math.max(...title.split(" ").map((w) => w.length));
  for (const px of [98, 88, 78, 68, 58, 50, 42]) {
    const perLine = Math.floor(524 / (px * 0.66));
    if (longest <= perLine && Math.ceil(title.length / (perLine * 0.8)) * px * 1.03 <= 330) return px;
  }
  return 36;
}

type Card = { shape: keyof typeof backdrop; title: string; /** Each on its own line under the title. */ lines?: (string | undefined)[]; /** Set inside the metal ticket: a big line over a small one. */ stub?: [string, string] };

export async function socialCard({ shape, title, lines = [], stub }: Card) {
  const [back, [display, text]] = await Promise.all([backdrop[shape](), fonts()]);
  const heading = drawable(title) || site.name;
  const under = lines.map((l) => drawable(l ?? "")).filter(Boolean);
  const picture = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", fontFamily: "Text", color: "#0c1310" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- this is drawn into a picture, not a page */}
        <img alt="" src={`data:image/jpeg;base64,${back.toString("base64")}`} width={size.width} height={size.height} style={{ position: "absolute", inset: 0 }} />
        <div style={{ position: "absolute", left: 56, top: 50, bottom: 50, width: 524, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          {/* Not next to a headline that already says it. */}
          <div style={{ display: "flex", alignItems: "center", fontSize: 34, opacity: heading === site.name ? 0 : 1 }}>
            <svg width={86} height={44} viewBox={`0 0 ${LOGO_BOX.w} ${LOGO_BOX.h}`} fill="none" stroke="#2e8e46">
              <path d={LOGO_ARCS} strokeWidth={LOGO_ARC_WIDTH} />
              <path d={LOGO_BAR} strokeWidth={LOGO_BAR_WIDTH} />
            </svg>
            <span style={{ marginLeft: 18 }}>{site.name}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Display", fontSize: titleSize(heading), lineHeight: 1.03, letterSpacing: "-0.035em" }}>{heading}</div>
            {under.length > 0 && <div style={{ display: "flex", flexDirection: "column", marginTop: 24, fontSize: 34, lineHeight: 1.24, color: "#0b4a2b" }}>{under.map((l) => <span key={l}>{l}</span>)}</div>}
          </div>
        </div>
        {stub && (
          <div style={{ position: "absolute", left: 660, top: 216, width: 318, height: 196, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: "rotate(-1.6deg)" }}>
            <div style={{ display: "flex", fontFamily: "Display", fontSize: 76, lineHeight: 1, letterSpacing: "-0.04em" }}>{drawable(stub[0])}</div>
            <div style={{ display: "flex", marginTop: 14, fontSize: 34, color: "#434f49" }}>{drawable(stub[1])}</div>
          </div>
        )}
      </div>
    ),
    { ...size, fonts: [{ name: "Display", data: display, weight: 400 }, { name: "Text", data: text, weight: 400 }] },
  );
  const jpeg = await sharp(Buffer.from(await picture.arrayBuffer())).jpeg({ quality: 88, chromaSubsampling: "4:4:4" }).toBuffer();
  // Titles and dates can change, so nothing keeps this for long.
  return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400" } });
}
