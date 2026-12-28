"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button, Field } from "@/components/site/ui";
import { openCertificate, type CodeState } from "./actions";
import styles from "./certificates.module.css";

export function CodeForm() {
  const form = useRef<HTMLFormElement>(null);
  const [state, submit, pending] = useActionState(async (last: CodeState, data: FormData): Promise<CodeState> => openCertificate(last, data), { typed: "" });
  useEffect(() => {
    if (state.error) form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [state]);
  return (
    <form ref={form} action={submit} noValidate className={styles.form}>
      <Field label="Certificate code" name="code" required maxLength={300} autoComplete="off" autoCapitalize="characters" spellCheck={false} defaultValue={state.typed} error={state.error} hint="16 characters, at the bottom of the certificate. Pasting the whole link works too." />
      <Button type="submit" aria-disabled={pending || undefined}>{pending ? "Checking" : "Check it"}</Button>
    </form>
  );
}
