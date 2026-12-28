import Image from "next/image";
import { site } from "@/lib/content";
import { certificateUrl, plainUrl } from "./check";
import mark from "./print/mark.webp";
import { qr } from "./qr";
import { didWords, extraWords, issuedWords, nameStep, showCode, whenWords, type Certificate } from "./words";
import styles from "./sheet.module.css";

/** The certificate. A4 on its side on wide screens and on paper, a tall sheet on phones. Picture.tsx draws the same thing as a PNG: change both. */
export function Sheet({ certificate: c }: { certificate: Certificate }) {
  const url = certificateUrl(c.code);
  const code = qr(url);
  const extra = extraWords(c);
  return (
    <article className={styles.frame} data-certificate data-light aria-label={`Certificate for ${c.name}`}>
      <div className={styles.paper}>
        <Image className={styles.mark} src={mark} alt="" priority sizes="(max-width: 700px) 70vw, 420px" />
        <p className={styles.from}>
          <b>{site.name}</b>
          <span>{site.longName}, {site.place}</span>
        </p>
        <div className={styles.words}>
          <p className={styles.name} data-step={nameStep(c.name)}>{c.name}</p>
          <p className={styles.did}>{didWords(c)}</p>
          <p className={styles.event} data-long={c.event.title.length > 34 || undefined}>{c.event.title}</p>
          {extra && <p className={styles.when}>{extra}</p>}
          <p className={styles.when}>{whenWords(c)}</p>
        </div>
        <div className={styles.proof}>
          <p>
            Issued {issuedWords(c)} by the student chapter, not by KIIT University or GeeksforGeeks.
          </p>
          <p>
            Check it at <b>{plainUrl(url).replace(c.code, "")}</b>
            <b className={styles.code}>{showCode(c.code)}</b>
          </p>
        </div>
        <svg className={styles.qr} viewBox={`0 0 ${code.size} ${code.size}`} role="img" aria-label="QR code that opens this page" shapeRendering="crispEdges">
          <path d={code.d} fill="currentColor" />
        </svg>
      </div>
    </article>
  );
}
