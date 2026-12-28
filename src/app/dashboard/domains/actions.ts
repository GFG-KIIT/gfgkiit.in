"use server";
import { revalidatePath } from "next/cache";
import { text } from "@/components/dash/helpers";
import { forWhom, isDomain, isId } from "@/components/dash-tasks/shared";
import { ADMIN, headsAdmins } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { reason } from "@/lib/db";
import { asMe, getMe } from "@/lib/session";

const HEADS = "Only the Administration lead, the president and the vice president assign admins.";
const why: Record<string, string> = {
  not_allowed: HEADS,
  two_already: "This domain has two admins already. Take one off first.",
  not_an_admin: "Only members of Administration can look after a domain. Move them there first.",
  duplicate: "They look after this domain already.",
};
async function mine(data: FormData) {
  const me = await getMe(), domain = text(data, "domain"), person = text(data, "person");
  return { may: Boolean(me && headsAdmins(me)), domain, person, real: isDomain(domain) && domain !== ADMIN };
}

export async function assignAdmin(_: ActionState, data: FormData): Promise<ActionState> {
  const { may, domain, person, real } = await mine(data);
  if (!may) return failed(HEADS);
  if (!real) return failed("Reload the page and try again.");
  if (!isId(person)) return failed("Pick someone first.", { person }, { person: "Pick someone first." });
  try {
    const [admin] = await asMe(async (tx) => {
      await tx`insert into domain_admins (domain, person_id) values (${domain}, ${person})`;
      return tx<{ name: string }[]>`select name from people where id = ${person}`;
    });
    revalidatePath("/dashboard", "layout");
    return ok(`${admin?.name ?? "They"} looks after ${forWhom(domain)} now. No mail is sent, so tell them.`);
  } catch (error) {
    return failed(why[reason(error)] ?? "That didn't save. Try again.", { person });
  }
}

export async function removeAdmin(_: ActionState, data: FormData): Promise<ActionState> {
  const { may, domain, person } = await mine(data);
  if (!may) return failed(HEADS);
  try {
    const rows = isId(person) ? await asMe((tx) => tx`delete from domain_admins where domain = ${domain} and person_id = ${person} returning person_id`) : [];
    if (!rows.length) return failed("They were taken off already. Reload the page.");
  } catch (error) {
    return failed(why[reason(error)] ?? "That didn't save. Try again.");
  }
  revalidatePath("/dashboard", "layout");
  return ok(`They don't look after ${forWhom(domain)} any more.`);
}
