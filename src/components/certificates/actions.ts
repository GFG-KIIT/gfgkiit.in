"use server";
import { redirect } from "next/navigation";
import { tidyCode } from "./words";

export type CodeState = { typed: string; error?: string };

/** Only tidies the code. The certificate's own page does the checking, and the counting of guesses. */
export async function openCertificate(_: CodeState, data: FormData): Promise<CodeState> {
  const raw = data.get("code");
  const typed = typeof raw === "string" ? raw.trim().slice(0, 300) : "";
  const code = tidyCode(typed);
  if (!code) return { typed, error: typed ? "A code has 16 characters, numbers and the letters A to F. Check for a missing one." : "Type the code first." };
  redirect(`/certificates/${code}`);
}
