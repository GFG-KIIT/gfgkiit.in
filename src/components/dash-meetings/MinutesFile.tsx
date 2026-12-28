"use client";
import { FileText } from "lucide-react";
import { useState } from "react";
import { DashCheck, DashField } from "@/components/dash";
import { accept, limitsSaid, refuse, showSize } from "./limits";
import styles from "./meeting.module.css";

/** The one file that goes with the minutes. A file that's too big or of the wrong kind is refused here, before anything is sent. */
export function MinutesFile({ meeting, now }: { meeting: string; now: { name: string; size: number } | null }) {
  const [said, say] = useState("");
  return (
    <div className={styles.file}>
      {now && <Attached meeting={meeting} {...now} />}
      <DashField
        label={now ? "Put another file in its place" : "Attach a file"} name="file" type="file" optional accept={accept} hint={limitsSaid}
        onChange={(e) => {
          const picked = e.target.files?.[0], answer = picked ? refuse(picked) : null;
          say(typeof answer === "string" ? answer : "");
          if (typeof answer === "string") e.target.value = "";
        }}
      />
      <p role="alert">{said}</p>
      {now && <DashCheck label="Take the file away" name="drop" hint="It's deleted when you save." />}
    </div>
  );
}
export const Attached = ({ meeting, name, size }: { meeting: string; name: string; size: number }) => (
  <a className={styles.attached} href={`/dashboard/meetings/${meeting}/file`} download>
    <FileText size={22} aria-hidden="true" />
    <span><strong>{name}</strong><span>Download, {showSize(size)}</span></span>
  </a>
);
