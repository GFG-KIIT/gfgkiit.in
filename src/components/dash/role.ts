import { type Access, accessName, roleOf } from "@/lib/access";
import { domainName } from "@/lib/content";

/** What the menu calls this person: "Web lead", "Admin", "Vice president". */
export function roleName(me: { access: Access; domain: string | null }) {
  const role = roleOf(me), domain = domainName(me.domain ?? undefined);
  return role === "admin" ? "Admin" : role === "admin_lead" ? "Administration lead" : role === "lead" && domain ? `${domain} lead` : role === "member" && domain ? `${domain} member` : accessName[me.access];
}
