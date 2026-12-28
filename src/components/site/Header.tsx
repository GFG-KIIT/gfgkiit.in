import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { atLeast } from "@/lib/access";
import { firstName } from "@/lib/account";
import { site } from "@/lib/content";
import { wired } from "@/lib/env";
import { getMe } from "@/lib/session";
import { HeaderBar } from "./HeaderBar";
import { ButtonLink } from "./ui";
import styles from "./header.module.css";

/** The bar is part of the static page. Who you are streams into its right end, where nothing beside it has to move. */
export function Header() {
  const open = wired.google() || wired.local();
  return (
    <HeaderBar
      name={site.name}
      nav={site.nav}
      corner={open ? <Suspense fallback={<Join />}><Corner /></Suspense> : <Join />}
      account={open && <Suspense fallback={null}><MenuLine /></Suspense>}
    />
  );
}

/** Only the first name, and whether the dashboard is theirs, reach the browser. If the database is away, the page still works and offers sign-in. */
async function whoIsHere() {
  try {
    const me = await getMe();
    return me && { name: me.status === "new" ? "Your pass" : firstName(me.name), insider: atLeast(me.access, "member") };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
const Join = () => <ButtonLink href="/join" className={styles.join}>Join</ButtonLink>;

async function Corner() {
  const me = await whoIsHere();
  if (!me) return <><Link href="/sign-in" className={styles.signIn}>Sign in</Link><Join /></>;
  const { name, insider } = me;
  return (
    <>
      {insider && <Link href="/dashboard" className={styles.room}>Dashboard</Link>}
      <Link href="/me" className={styles.me} data-small={insider || undefined}><i aria-hidden="true" /><span>{name}</span>{name !== "Your pass" && <span className="sr-only">, open your pass</span>}</Link>
    </>
  );
}
async function MenuLine() {
  const me = await whoIsHere();
  return <li className={styles.menuEnd}>{me?.insider && <Link href="/dashboard">Dashboard</Link>}{me ? <Link href="/me">My pass</Link> : <Link href="/sign-in">Sign in</Link>}</li>;
}
