"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useId, useState } from "react";
import { Avatar } from "@/components/dash/Avatar";
import { shrink } from "@/lib/shrink";
import s from "./account.module.css";

/** Saves the moment a picture is chosen, apart from the form around it. */
export function PhotoField({ me, name, avatar, on, wall }: { /** Whose photo this is. */ me: string; name: string; avatar: string | null; /** False while there is nowhere to keep photos. */ on: boolean; /** Only members can add one. Whoever has left can only remove theirs. */ wall: boolean }) {
  const id = useId();
  const router = useRouter();
  const [now, setNow] = useState(avatar);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ message: string; bad?: boolean }>();

  async function send(method: "POST" | "DELETE", body = new FormData()) {
    body.set("me", me);
    const answer = await fetch("/me/photo", { method, body });
    const { message, avatar } = (await answer.json()) as { message: string; avatar?: string | null };
    if (answer.ok) { setNow(avatar ?? null); router.refresh(); }
    setSaid({ message, bad: !answer.ok });
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setSaid(undefined);
    await work().catch(() => setSaid({ message: "That didn’t reach us. Check your connection and try again.", bad: true }));
    setBusy(false);
  }
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // So the same file can be picked again after a failure.
    if (!file || busy) return;
    void run(async () => {
      const small = await shrink(file, 1280).catch(() => null);
      if (!small) return setSaid({ message: "Your browser can’t open that picture. Try a JPG or a PNG.", bad: true });
      const body = new FormData();
      body.set("photo", small);
      await send("POST", body);
    });
  };

  return (
    <div className={s.photo}>
      <Avatar name={name || "?"} src={now} size={84} />
      <div>
        <p id={`${id}-what`}><b>Photo</b>{wall ? " (optional). " : ". "}{!wall ? "This is from when you were on the members wall. It isn’t shown there any more, and you can delete it here." : on ? "So people can find you at events. It’s cropped to a square." : "Photos aren’t switched on yet."}</p>
        {(on || !wall) && (
          <div className={s.row}>
            {wall && <label className={s.pick} data-busy={busy || undefined}>
              <input type="file" accept="image/*" onChange={pick} aria-disabled={busy || undefined} aria-describedby={`${id}-what`} />
              <span>{busy ? "Saving the photo" : now ? "Change photo" : "Add a photo"}</span>
            </label>}
            {now && !busy && <button type="button" className={s.textButton} onClick={() => void run(() => send("DELETE"))}>Remove photo</button>}
          </div>
        )}
        <p role="status" className={s.said} data-bad={said?.bad || undefined}>{said?.message}</p>
      </div>
    </div>
  );
}
