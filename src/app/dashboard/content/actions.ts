"use server";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { text } from "@/components/dash/helpers";
import { GOALS, NUMBERS, goalLimits, numberLimits, readGoals, readNumbers } from "@/components/dash-content/blocks";
import { cleanLogo, problems } from "@/components/dash-content/logo";
import { mayEnter } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { reason } from "@/lib/db";
import { readImage } from "@/lib/images";
import { asMe, getMe } from "@/lib/session";
import { canStore, putFile, removeFile } from "@/lib/storage";
import { tags } from "@/lib/tags";

const isCore = async () => { const me = await getMe(); return me !== null && mayEnter(me, "content"); };
const NOT_CORE = "Only the core team can change what's on the site.";
const NO_STORAGE = "Pictures can't be saved yet, because storage isn't set up.";
const MARKED = "Not saved yet. Check the fields marked in red.";
function changed(tag: (typeof tags)[keyof typeof tags]) {
  updateTag(tag);
  revalidatePath("/dashboard/content", "layout");
}
/** The row is saved, so a picture nobody uses any more is only clutter. It never fails the save. */
const tidy = (bucket: "photos" | "avatars", src: string | null | undefined) => (src ? removeFile(bucket, src).catch(() => console.error(`An unused file was left in ${bucket}.`)) : undefined);
const fileFrom = (data: FormData, name: string) => {
  const file = data.get(name);
  return file instanceof File && file.size ? file : null;
};

// Alumni -----------------------------------------------------------------------------------------------------------
export async function saveAlumnus(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), then = text(data, "then");
  const values = { name: text(data, "name"), batch: text(data, "batch"), then_role: text(data, "then_role"), now_role: text(data, "now_role"), achievement: text(data, "achievement") };
  if (!(await isCore())) return failed(NOT_CORE, values);
  const consent = text(data, "consent") === "on";
  const batch = Number(values.batch), thisYear = new Date().getFullYear();
  const errors: Record<string, string> = {};
  if (!values.name) errors.name = "Write their name.";
  else if (values.name.length > 80) errors.name = "Keep it under 80 characters.";
  if (!Number.isInteger(batch) || batch < 2020 || batch > thisYear) errors.batch = `Give the year they graduated, from 2020 to ${thisYear}.`;
  if (!values.then_role || values.then_role.length > 80) errors.then_role = "Say what they did here, in under 80 characters.";
  if (!values.now_role || values.now_role.length > 120) errors.now_role = "Say what they do now, in under 120 characters.";
  if (!values.achievement || values.achievement.length > 200) errors.achievement = "Say what's worth celebrating, in under 200 characters.";
  if (then === "publish" && !consent) errors.consent = "Ask them first, then tick this. Nobody goes on the site without saying yes.";
  if (Object.keys(errors).length) return failed(MARKED, values, errors);

  const photo = fileFrom(data, "photo");
  let stored: string | null = null, old: string | null = null;
  try {
    if (photo) {
      if (!canStore()) return failed(NO_STORAGE, values, { photo: NO_STORAGE });
      const image = await readImage(photo, 600, true);
      if (!image) return failed(MARKED, values, { photo: "That isn't a picture we can open. Try a JPEG or PNG." });
      stored = await putFile("avatars", `alumni/${image.name}`, image.bytes, image.type);
    }
    const found = await asMe(async (tx) => {
      const [was] = id ? await tx<{ avatar: string | null; published: boolean }[]>`select avatar, published from alumni where id = ${id} for update` : [];
      if (id && !was) return false;
      const avatar = stored ?? (text(data, "drop") === "on" ? null : (was?.avatar ?? null));
      // Taking the yes back takes them off the site, whichever button was pressed.
      const published = consent && (then === "publish" || (then === "keep" && Boolean(was?.published)));
      const row = { ...values, batch, avatar, consent, published };
      if (was) await tx`update alumni set ${tx(row)} where id = ${id}`;
      else {
        // Last in line, so this list and the home page can't disagree about who comes first.
        const [{ sort }] = await tx<{ sort: number }[]>`select coalesce(max(sort), -1) + 1 as sort from alumni`;
        await tx`insert into alumni ${tx({ ...row, sort })}`;
      }
      if (was && was.avatar !== avatar) old = was.avatar;
      return true;
    });
    if (!found) {
      await tidy("avatars", stored);
      return failed("That entry is gone. Somebody may have deleted it.", values);
    }
  } catch (error) {
    await tidy("avatars", stored);
    return failed(reason(error) === "not_allowed" ? NOT_CORE : "That didn't save. Try again.", values);
  }
  await tidy("avatars", old);
  changed(tags.alumni);
  redirect("/dashboard/content");
}

export async function showAlumnus(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await isCore())) return failed(NOT_CORE);
  const published = text(data, "show") === "yes";
  try {
    const rows = await asMe((tx) => tx`update alumni set published = ${published} where id = ${text(data, "id")} and (consent or not ${published}) returning id`);
    if (!rows.length) return failed("They haven't said yes yet. Open the entry and tick that first.");
  } catch {
    return failed("That didn't save. Try again.");
  }
  changed(tags.alumni);
  return ok(published ? "They're on the site." : "They're off the site.");
}

export async function deleteAlumnus(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await isCore())) return failed(NOT_CORE);
  try {
    // A person may have asked for this, so the photo has to go with the entry. If it can't, nothing is deleted.
    const gone = await asMe(async (tx) => {
      const [row] = await tx<{ avatar: string | null }[]>`delete from alumni where id = ${text(data, "id")} returning avatar`;
      if (row?.avatar) await removeFile("avatars", row.avatar);
      return Boolean(row);
    });
    if (!gone) return failed("That entry is already gone.");
  } catch {
    return failed("It wasn't deleted. Take them off the site for now, and try again.");
  }
  changed(tags.alumni);
  return ok("Entry deleted.");
}

// Companies ----------------------------------------------------------------------------------------------------------
/**
 * An SVG can carry scripts and is served from our own address, so none is ever kept. The browser draws it into a picture first,
 * and the server draws that again from its pixels: whatever arrives, only a plain WebP is stored.
 */
async function readLogo(file: File): Promise<{ bytes: Buffer } | { problem: string }> {
  const problem = "Use a PNG, WebP or SVG of the logo, under 1 MB.";
  if (file.size > 1_000_000) return { problem };
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 20_000_000, failOn: "error" });
    if (!["png", "webp", "jpeg"].includes((await image.metadata()).format ?? "")) return { problem };
    const { data, info } = await image.rotate().resize({ width: 1600, height: 400, fit: "inside", withoutEnlargement: true }).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const clean = cleanLogo({ data, width: info.width, height: info.height });
    if (typeof clean === "string") return { problem: problems[clean] };
    return { bytes: await sharp(clean.data, { raw: { width: clean.width, height: clean.height, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toBuffer() };
  } catch {
    return { problem };
  }
}

export async function saveCompany(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  const values = { name: text(data, "name"), scale: text(data, "scale") };
  if (!(await isCore())) return failed(NOT_CORE, values);
  const scale = Number(values.scale), file = fileFrom(data, "logo");
  const errors: Record<string, string> = {};
  if (!values.name || values.name.length > 80) errors.name = "Write the company's name, in under 80 characters.";
  if (!(scale >= 0.4 && scale <= 2)) errors.scale = "Pick a size on the slider.";
  if (!file && !id) errors.logo = "Add the logo.";
  if (Object.keys(errors).length) return failed(MARKED, values, errors);

  let stored: string | null = null, old: string | null = null;
  try {
    if (file) {
      if (!canStore()) return failed(NO_STORAGE, values, { logo: NO_STORAGE });
      const logo = await readLogo(file);
      if ("problem" in logo) return failed(MARKED, values, { logo: logo.problem });
      stored = await putFile("photos", `logos/${randomUUID()}.webp`, logo.bytes, "image/webp");
    }
    const found = await asMe(async (tx) => {
      if (!id) {
        await tx`insert into companies (name, logo, scale, sort) select ${values.name}, ${stored}, ${scale}, coalesce(max(sort), -1) + 1 from companies`;
        return true;
      }
      const [was] = await tx<{ logo: string }[]>`select logo from companies where id = ${id} for update`;
      if (!was) return false;
      await tx`update companies set name = ${values.name}, scale = ${scale}, logo = ${stored ?? was.logo} where id = ${id}`;
      if (stored) old = was.logo;
      return true;
    });
    if (!found) {
      await tidy("photos", stored);
      return failed("That company is gone. Somebody may have removed it.", values);
    }
  } catch (error) {
    await tidy("photos", stored);
    if (reason(error) === "duplicate") return failed(MARKED, values, { name: "That company is already on the list." });
    return failed(reason(error) === "not_allowed" ? NOT_CORE : "That didn't save. Try again.", values);
  }
  await tidy("photos", old);
  changed(tags.companies);
  redirect("/dashboard/content/companies");
}

export async function deleteCompany(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await isCore())) return failed(NOT_CORE);
  let logo: string | undefined;
  try {
    [{ logo } = { logo: undefined }] = await asMe((tx) => tx<{ logo?: string }[]>`delete from companies where id = ${text(data, "id")} returning logo`);
    if (!logo) return failed("That company is already gone.");
  } catch {
    return failed("It wasn't removed. Try again.");
  }
  await tidy("photos", logo);
  changed(tags.companies);
  return ok("Company removed.");
}

/** One place up or down. Numbers the whole list again, so entries that share a place sort themselves out. */
export async function moveRow(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await isCore())) return failed(NOT_CORE);
  const table = text(data, "list") === "companies" ? "companies" : "alumni", by = text(data, "by") === "-1" ? -1 : 1;
  try {
    const moved = await asMe(async (tx) => {
      const ids = (await tx<{ id: string }[]>`select id from ${tx(table)} order by sort, name, id for update`).map((r) => r.id);
      const at = ids.indexOf(text(data, "id")), to = at + by;
      if (at < 0 || to < 0 || to >= ids.length) return false;
      [ids[at], ids[to]] = [ids[to], ids[at]];
      await tx`update ${tx(table)} t set sort = o.at - 1 from unnest(${ids}::uuid[]) with ordinality o(id, at) where t.id = o.id and t.sort <> o.at - 1`;
      return true;
    });
    if (!moved) return failed("It can't go any further that way.");
  } catch {
    return failed("The order didn't save. Try again.");
  }
  changed(table === "companies" ? tags.companies : tags.alumni);
  return ok("Order saved.");
}

// Goals and numbers ----------------------------------------------------------------------------------------------------
/** Reads "title-0", "line-0" and so on. */
function readRows(data: FormData, count: number, limits: Record<string, number>) {
  const values: Record<string, string> = {}, errors: Record<string, string> = {};
  const rows = Array.from({ length: count }, (_, i) =>
    Object.fromEntries(Object.entries(limits).map(([name, most]) => {
      const key = `${name}-${i}`, value = text(data, key).replace(/\s+/g, " ");
      values[key] = value;
      if (!value) errors[key] = "This can't be empty.";
      else if (value.length > most) errors[key] = `Keep it under ${most} characters.`;
      return [name, value];
    })));
  return { rows, values, errors };
}
async function saveBlock(key: "goals" | "product_numbers", data: FormData, count: number, limits: Record<string, number>, check: (value: unknown) => { [name: string]: string }[] | null): Promise<ActionState> {
  const { rows, values, errors } = readRows(data, count, limits);
  if (!(await isCore())) return failed(NOT_CORE, values);
  if (Object.keys(errors).length) return failed(MARKED, values, errors);
  // The home page trusts this shape, so nothing else gets in.
  const value = check(rows);
  if (!value) return failed("That didn't add up, so nothing was saved. Reload the page and try again.", values);
  try {
    const saved = await asMe((tx) => tx`
      insert into site_blocks as b (key, value) values (${key}, ${tx.json(value)})
      on conflict (key) do update set value = excluded.value, updated_at = now() where b.updated_at::text = ${text(data, "seen")} returning key`);
    if (!saved.length) return failed("Somebody else changed these while you were typing. Copy your words, reload the page and put them in again.", values);
  } catch (error) {
    return failed(reason(error) === "not_allowed" ? NOT_CORE : "That didn't save. Try again.", values);
  }
  changed(tags.blocks);
  return ok("Saved. It's on the home page.");
}
export const saveGoals = async (_: ActionState, data: FormData) => saveBlock("goals", data, GOALS, goalLimits, readGoals);
export const saveNumbers = async (_: ActionState, data: FormData) => saveBlock("product_numbers", data, NUMBERS, numberLimits, readNumbers);
