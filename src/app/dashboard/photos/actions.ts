"use server";
import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { text, toLines } from "@/components/dash/helpers";
import { atLeast, mayEnter } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { reason } from "@/lib/db";
import { asMe, getMe } from "@/lib/session";
import { getFile, putFile, removeFile } from "@/lib/storage";
import { tags } from "@/lib/tags";

/** Every action here is held by the database too: a lead reaches only the albums of events they run. */
const isTeam = async (needed: "lead" | "core") => { const me = await getMe(); return Boolean(me && mayEnter(me, "photos") && atLeast(me.access, needed)); };
const NOT_YOURS = "That photo isn't yours to change, or it's gone.";
/** The resized copies people loaded live in caches for an hour or so, one after another. */
const LINGERS = "A small copy can hang on for a few hours at its own address.";
function changed() {
  updateTag(tags.albums);
  revalidatePath("/dashboard/photos", "layout");
}

export async function savePhoto(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await isTeam("lead"))) return failed("Only whoever runs the event can change photos.");
  const values = { alt: text(data, "alt"), caption: text(data, "caption") };
  const errors: Record<string, string> = {};
  if (values.alt.length > 300) errors.alt = "Keep it under 300 characters.";
  if (values.caption.length > 120) errors.caption = "Keep it under 120 characters.";
  if (Object.keys(errors).length) return failed("Not saved yet. Shorten the marked field.", values, errors);
  try {
    const rows = await asMe((tx) => tx`update photos set alt = ${values.alt}, caption = ${values.caption || null} where id = ${text(data, "id")} returning id`);
    if (!rows.length) return failed(NOT_YOURS, values);
  } catch {
    return failed("That didn't save. Try again.", values);
  }
  changed();
  return ok(values.alt ? "Saved." : "Saved. It still needs a description.");
}

/** Hiding also gives the file a new name that only the team sees. A link somebody kept to the old one must stop showing the picture. */
async function rename(src: string) {
  const bytes = await getFile("photos", src.slice(src.indexOf("/photos/") + 8));
  if (!bytes) throw new Error("no file");
  return putFile("photos", `${src.split("/").at(-2)}/${randomUUID()}.webp`, bytes, "image/webp");
}
export async function hidePhoto(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await isTeam("lead"))) return failed("Only whoever runs the event can change photos.");
  const hidden = text(data, "hidden") === "yes";
  let copy = "", inCode = false;
  try {
    const found = await asMe(async (tx) => {
      const [row] = await tx<{ src: string }[]>`update photos set hidden = ${hidden} where id = ${text(data, "id")} returning src`;
      if (!row) return false;
      inCode = row.src.startsWith("/memories/");
      if (!hidden || inCode) return true;
      copy = await rename(row.src);
      await tx`update photos set src = ${copy} where id = ${text(data, "id")}`;
      await removeFile("photos", row.src);
      copy = ""; // The only one left now, so nothing below may clear it away.
      return true;
    });
    if (!found) return failed(NOT_YOURS);
  } catch {
    if (copy) await removeFile("photos", copy).catch(() => console.error("A photo's file was left behind in storage."));
    return failed(hidden ? "It's still on the site: hiding didn't work. Try again." : "That didn't work. Try again.");
  }
  changed();
  if (hidden && inCode) return ok("Out of the album. Its file is part of the site's code, so its own address still opens until the web team takes it out.");
  return ok(hidden ? `Hidden from the site. ${LINGERS}` : "It's back in the album.");
}

export async function deletePhoto(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await isTeam("lead"))) return failed("Only whoever runs the event can delete photos.");
  let src = "";
  try {
    // The file goes inside the same transaction: if it can't be removed, the photo stays listed and can be tried again.
    await asMe(async (tx) => {
      const [row] = await tx<{ src: string }[]>`delete from photos where id = ${text(data, "id")} returning src`;
      if (!row) return;
      await removeFile("photos", row.src);
      ({ src } = row);
    });
  } catch {
    return failed("The photo wasn't deleted. Hide it for now, and try again.");
  }
  if (!src) return failed(NOT_YOURS);
  changed();
  return ok(src.startsWith("/memories/") ? "Gone from the album. Ask the web team to take its file out of the code too." : `Photo deleted. ${LINGERS}`);
}

/** Called after a drag or a move button. The first photo that isn't hidden is the cover. */
export async function saveOrder(albumId: string, ids: string[]): Promise<ActionState> {
  if (!(await isTeam("lead"))) return failed("Only whoever runs the event can change photos.");
  if (typeof albumId !== "string" || !Array.isArray(ids) || ids.length > 2000 || ids.some((id) => typeof id !== "string")) return failed("That order can't be saved.");
  try {
    const mine = await asMe(async (tx) => {
      const [{ runs }] = await tx<{ runs: boolean }[]>`select app.runs_album(${albumId}) as runs`;
      // Asked first, because an order that was already right changes no rows either.
      if (runs) await tx`
        update photos p set sort = o.at - 1 from unnest(${ids}::uuid[]) with ordinality o(id, at)
        where p.id = o.id and p.album_id = ${albumId} and p.sort <> o.at - 1`;
      return runs;
    });
    if (!mine) return failed("That album isn't yours to change.");
  } catch {
    return failed("The new order didn't save, so it's back to how it was. Try again.");
  }
  changed();
  return ok("Order saved.");
}

export async function showAlbum(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await isTeam("lead"))) return failed("Only whoever runs the event can change albums.");
  const published = text(data, "show") === "yes";
  try {
    const rows = await asMe((tx) => tx`update albums set published = ${published} where id = ${text(data, "id")} returning id`);
    if (!rows.length) return failed("That album isn't yours to change.");
  } catch {
    return failed("That didn't save. Try again.");
  }
  changed();
  return ok(published ? "The album is on the site." : "The whole album is off the site. Whoever kept the address of a single photo can still open it, so hide or delete the ones that have to be gone.");
}

function readWords(data: FormData) {
  const values = { title: text(data, "title"), date: text(data, "date"), place: text(data, "place"), text: text(data, "text") };
  const errors: Record<string, string> = {};
  if (!values.title) errors.title = "Give it a title.";
  else if (values.title.length > 100) errors.title = "Keep it under 100 characters.";
  if (values.date.length > 60) errors.date = "Keep it under 60 characters.";
  if (values.place.length > 120) errors.place = "Keep it under 120 characters.";
  if (values.text.length > 3000) errors.text = "Keep it under 3,000 characters.";
  return { values, errors, row: { title: values.title, date_label: values.date || null, place: values.place || null, text: toLines(values.text), published: text(data, "published") === "on" } };
}

export async function addAlbum(_: ActionState, data: FormData): Promise<ActionState> {
  const { values, errors, row } = readWords(data);
  if (!(await isTeam("core"))) return failed("Only the core team can add albums that belong to no event.", values);
  if (Object.keys(errors).length) return failed("Not added yet. Check the fields marked in red.", values, errors);
  const plain = row.title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-$/, "");
  let id = "";
  try {
    id = await asMe(async (tx) => {
      const slug = plain.length < 2 ? `album-${randomBytes(3).toString("hex")}` : plain;
      const [taken] = await tx`select from events where slug = ${slug} union all select from albums where slug = ${slug}`;
      const [made] = await tx<{ id: string }[]>`insert into albums ${tx({ ...row, slug: taken ? `${slug}-${randomBytes(2).toString("hex")}` : slug })} returning id`;
      return made.id;
    });
  } catch (error) {
    return failed(reason(error) === "not_allowed" ? "Only the core team can add albums that belong to no event." : "The album wasn't added. Try again.", values);
  }
  changed();
  redirect(`/dashboard/photos/${id}`);
}

export async function saveAlbum(_: ActionState, data: FormData): Promise<ActionState> {
  const { values, errors, row } = readWords(data);
  if (!(await isTeam("core"))) return failed("Only the core team can change these words.", values);
  if (Object.keys(errors).length) return failed("Not saved yet. Check the fields marked in red.", values, errors);
  try {
    const rows = await asMe((tx) => tx`update albums set ${tx(row)} where id = ${text(data, "id")} and event_id is null returning id`);
    if (!rows.length) return failed("That album is gone, or its words come from an event.", values);
  } catch {
    return failed("That didn't save. Try again.", values);
  }
  changed();
  return ok("Album saved.");
}

export async function deleteAlbum(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await isTeam("core"))) return failed("Only the core team can delete albums.");
  try {
    const gone = await asMe(async (tx) => {
      const id = text(data, "id");
      const photos = await tx<{ src: string }[]>`select src from photos where album_id = ${id}`;
      const rows = await tx`delete from albums where id = ${id} and event_id is null returning id`;
      if (rows.length) await Promise.all(photos.map((p) => removeFile("photos", p.src)));
      return rows.length;
    });
    if (!gone) return failed("That album is already gone, or it belongs to an event.");
  } catch {
    return failed("The album wasn't deleted. Take it off the site for now, and try again.");
  }
  changed();
  redirect("/dashboard/photos");
}
