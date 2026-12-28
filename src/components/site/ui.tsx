import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import styles from "./ui.module.css";

type Tone = "solid" | "quiet" | "clear";
const tone = (t: Tone, extra = "") => `${styles.button} ${styles[t]} ${extra}`;

/** solid: one per view. clear: glass, for a second action on the studio backdrop. quiet: underlined text. */
export function Button({ look = "solid", className, ...rest }: ComponentProps<"button"> & { look?: Tone }) {
  return <button className={tone(look, className)} {...rest} />;
}
export function ButtonLink({ look = "solid", className, ...rest }: ComponentProps<typeof Link> & { look?: Tone }) {
  return <Link className={tone(look, className)} {...rest} />;
}

type FieldProps = { label: string; name: string; error?: string; hint?: string };
function Shell({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className={styles.field} data-bad={error ? "" : undefined}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <p id={`${id}-note`} className={styles.hint}>{hint}</p>}
      {error && <p id={`${id}-note`} className={styles.error}>{error}</p>}
    </div>
  );
}
const wire = (id: string, error?: string, hint?: string) => ({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-note` : undefined });

export function Field({ label, name, error, hint, ...rest }: FieldProps & ComponentProps<"input">) {
  const id = `f-${name}`;
  return <Shell id={id} label={label} error={error} hint={hint}><input name={name} {...wire(id, error, hint)} {...rest} /></Shell>;
}
export function TextField({ label, name, error, hint, ...rest }: FieldProps & ComponentProps<"textarea">) {
  const id = `f-${name}`;
  return <Shell id={id} label={label} error={error} hint={hint}><textarea name={name} rows={5} {...wire(id, error, hint)} {...rest} /></Shell>;
}
export function SelectField({ label, name, error, hint, children, ...rest }: FieldProps & ComponentProps<"select">) {
  const id = `f-${name}`;
  return <Shell id={id} label={label} error={error} hint={hint}><select name={name} {...wire(id, error, hint)} {...rest}>{children}</select></Shell>;
}
/** Hidden from people, irresistible to bots. Pair with looksLikeBot(). */
export function BotTrap() {
  return <div className={styles.trap} aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>;
}
