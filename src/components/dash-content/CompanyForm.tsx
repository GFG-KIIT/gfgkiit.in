"use client";
import { useRef, useState, type ChangeEvent } from "react";
import { saveCompany } from "@/app/dashboard/content/actions";
import { ActionForm, ButtonLink, DashField } from "@/components/dash";
import { failed, type Action } from "@/lib/action";
import { LogoWall, type Logo } from "./LogoWall";
import { cleanLogo, problems } from "./logo";
import styles from "./content.module.css";

type Picked = { file: File; url: string } | { problem: string };

/** Draws whatever was picked, an SVG included, into pixels. Nothing inside an SVG can run in an <img>, and only the picture is sent. */
async function prepare(file: File): Promise<Picked> {
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    const [w, h] = [image.naturalWidth, image.naturalHeight];
    const fit = Math.min(1600 / w, 400 / h, file.type === "image/svg+xml" ? Infinity : 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * fit);
    canvas.height = Math.round(h * fit);
    const pen = canvas.getContext("2d", { willReadFrequently: true })!;
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const clean = cleanLogo(pen.getImageData(0, 0, canvas.width, canvas.height));
    if (typeof clean === "string") return { problem: problems[clean] };
    canvas.width = clean.width;
    canvas.height = clean.height;
    const pixels = pen.createImageData(clean.width, clean.height);
    pixels.data.set(clean.data);
    pen.putImageData(pixels, 0, 0);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    return { file: new File([blob!], "logo.png", { type: "image/png" }), url: canvas.toDataURL("image/png") };
  } catch {
    return { problem: "This browser can't draw that file. Save the logo as a PNG and try again." };
  } finally {
    URL.revokeObjectURL(address);
  }
}

export function CompanyForm({ company, others }: { company?: Logo; /** Every logo in order, this one included. */ others: Logo[] }) {
  const [scale, setScale] = useState(company?.scale ?? 1);
  const [name, setName] = useState(company?.name ?? "");
  const [picked, setPicked] = useState<Picked | null>(null);
  // The drawing may still be going on when someone presses Save.
  const drawing = useRef<Promise<Picked> | null>(null);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const work = file ? prepare(file) : null;
    drawing.current = work;
    const result = await work;
    if (drawing.current === work) setPicked(result);
  };
  const save: Action = async (last, data) => {
    const drawn = await drawing.current;
    if (drawn && "problem" in drawn) return failed("Not saved yet. Check the logo.", {}, { logo: drawn.problem });
    if (drawn) data.set("logo", drawn.file);
    else data.delete("logo");
    return saveCompany(last, data);
  };

  const id = company?.id ?? "new";
  const logo = picked && "url" in picked ? picked.url : company?.logo;
  const mine = logo ? [{ id, name: name || "The new logo", logo, scale }] : [];
  const wall = company ? others.flatMap((o) => (o.id === id ? mine : [o])) : [...others, ...mine];
  return (
    <ActionForm action={save} submit={company ? "Save the company" : "Add the company"} fields={company && { id }} defaults={{ name: company?.name, scale: company?.scale ?? 1 }} also={<ButtonLink look="quiet" href="/dashboard/content/companies">Cancel</ButtonLink>}>
      <DashField label="Company" name="name" maxLength={80} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      <DashField
        label={company ? "New logo" : "Logo"}
        name="logo"
        type="file"
        accept="image/svg+xml,image/png,image/webp"
        optional={Boolean(company)}
        onChange={pick}
        hint={picked && "problem" in picked ? picked.problem : "An SVG or a large PNG from the company's own press page. It shows in one colour, and a plain background is taken off."}
      />
      <div className={styles.even}>
        <LogoWall logos={wall} mine={id} />
        <p>{logo ? "Move the slider until it looks as heavy as the others. Wide logos usually need less, square ones more." : "Your logo shows up here beside the others once you pick it."}</p>
      </div>
      <DashField label="Size" name="scale" type="range" min={0.4} max={2} step={0.02} className={styles.slider} onChange={(e) => setScale(Number(e.target.value))} aria-valuetext={`${Math.round(scale * 100)} percent`} hint={`${Math.round(scale * 100)}%`} />
    </ActionForm>
  );
}
