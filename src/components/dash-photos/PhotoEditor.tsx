"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { deletePhoto, hidePhoto, savePhoto } from "@/app/dashboard/photos/actions";
import { ActionForm, Button, ConfirmButton, DashField, DashText, InlineAction, Panel, Status, SubmitButton, say } from "@/components/dash";
import type { Action } from "@/lib/action";
import type { RoomPhoto } from "./AlbumRoom";
import styles from "./photos.module.css";

type Props = { photo: RoomPhoto; at: number; total: number; cover: boolean; before?: string; after?: string; onStep: (id: string) => void; onClose: () => void; onCover: () => void };

/** One photo, large, with its words beside it. Built for going through a whole album without leaving the keyboard. */
export function PhotoEditor({ photo, at, total, cover, before, after, onStep, onClose, onCover }: Props) {
  const top = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);
  const [wantsWords] = useState(!photo.alt);
  const [warn, setWarn] = useState(false);
  useEffect(() => {
    // With a keyboard, start typing at once. On a phone that would throw the keyboard over the photo.
    const words = wantsWords && window.matchMedia("(pointer: fine)").matches ? box.current?.querySelector<HTMLElement>("textarea") : null;
    (words ?? top.current)?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: "start" });
  }, [wantsWords]);

  /** Asks once before typed words are dropped. */
  const leave = (go: () => void) => {
    if (!dirty.current) return go();
    dirty.current = false;
    setWarn(true);
  };
  const save: Action = async (last, data) => {
    const result = await savePhoto(last, data);
    if (result.status !== "ok") return result;
    dirty.current = false;
    setWarn(false);
    if (data.get("then") !== "next") return result;
    say(result.message!);
    if (after) onStep(after);
    else onClose();
    return result;
  };
  const inCode = photo.src.startsWith("/memories/");
  return (
    <Panel>
      <div className={styles.editorTop}>
        <h2 ref={top} tabIndex={-1}>Photo {at + 1} of {total}</h2>
        {cover && <Status tone="good">Cover</Status>}
        {photo.hidden && <Status>Hidden</Status>}
        <div className={styles.steps}>
          <Button look="clear" small aria-disabled={!before || undefined} onClick={() => before && leave(() => onStep(before))}><ArrowLeft size={18} aria-hidden="true" /><span className="sr-only">Previous photo</span></Button>
          <Button look="clear" small aria-disabled={!after || undefined} onClick={() => after && leave(() => onStep(after))}><ArrowRight size={18} aria-hidden="true" /><span className="sr-only">Next photo</span></Button>
          <Button look="clear" small onClick={() => leave(onClose)}>All photos</Button>
        </div>
      </div>
      <p role="status" className={styles.warn}>{warn && "Your words aren't saved. Save them, or press again to leave without them."}</p>
      <div className={styles.editor}>
        <div className={styles.big} data-hidden={photo.hidden || undefined}>
          <Image src={photo.src} alt={photo.alt || "This photo has no description yet"} width={photo.width} height={photo.height} sizes="(max-width: 899px) 92vw, 60vw" loading="eager" />
        </div>
        <div className={styles.words}>
          <div ref={box} onInput={() => { dirty.current = true; setWarn(false); }}>
            <ActionForm
              action={save}
              fields={{ id: photo.id }}
              defaults={{ alt: photo.alt, caption: photo.caption }}
              buttons={
                <>
                  <SubmitButton name="then" value="next">{after ? "Save and go to the next" : "Save and finish"}</SubmitButton>
                  <SubmitButton look="clear" name="then" value="stay">Save</SubmitButton>
                </>
              }
            >
              <DashText label="Describe the photo" name="alt" rows={3} maxLength={300} optional hint="For people who can't see it. Say who is doing what, and where: “A member in a cap speaking while others sit on a wall”." />
              <DashField label="Caption" name="caption" maxLength={120} optional hint="Printed under the photo. A few words are enough." />
            </ActionForm>
          </div>
          <div className={styles.rare}>
            <InlineAction action={hidePhoto} fields={{ id: photo.id, hidden: photo.hidden ? "no" : "yes" }}>{photo.hidden ? "Show it on the site again" : "Hide from the site"}</InlineAction>
            {!cover && !photo.hidden && <Button look="clear" small onClick={onCover}>Make it the cover</Button>}
            <ConfirmButton
              action={deletePhoto}
              fields={{ id: photo.id }}
              small
              label="Delete"
              title="Delete this photo?"
              what={inCode ? "It leaves the album for good. Its file is part of the site's code, so the web team has to take that out as well." : "It leaves the album and its file is removed. This can't be undone."}
              confirm="Delete the photo"
              keep="Keep it"
            />
          </div>
          <p className={styles.quiet}>Did someone ask for it to come down? Hide it now, then decide.</p>
        </div>
      </div>
    </Panel>
  );
}
