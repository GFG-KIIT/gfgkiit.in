"use client";
import type { ReactNode } from "react";
import { ActionForm, say } from "@/components/dash";
import { invite } from "@/app/dashboard/recruitment/actions";
import type { Action } from "@/lib/action";

/** Inviting the last person takes this form away, so the answer goes to the bottom of the screen instead of beside the button. */
const inviteAndSay: Action = async (last, data) => {
  const result = await invite(last, data);
  if (result.status !== "ok") return result;
  say(result.message ?? "Invited.");
  return { ...result, message: "" };
};
export const InviteForm = ({ children }: { children: ReactNode }) => <ActionForm action={inviteAndSay} submit="Invite the ones I ticked" sending="Inviting">{children}</ActionForm>;
