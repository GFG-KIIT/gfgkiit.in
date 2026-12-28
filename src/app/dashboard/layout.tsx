import type { Metadata } from "next";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Notices } from "@/components/dash/notices";
import { Loading } from "@/components/dash/parts";
import { Shell, ShellWaiting } from "@/components/dash/Shell";
import styles from "@/components/dash/shell.module.css";
import { roomsFor } from "@/lib/access";
import { roleName } from "@/components/dash/role";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s | GFG KIIT dashboard" },
  robots: { index: false, follow: false },
};

/** The frame is static and arrives at once. Everything that depends on who is asking waits inside Suspense. */
export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className={styles.frame}>
      <a href="#main" className={styles.skip}>Skip to the page</a>
      <Suspense fallback={<ShellWaiting />}>
        <Menu />
      </Suspense>
      <main id="main" tabIndex={-1} className={styles.main}>
        <Suspense fallback={<Loading />}>
          <Door>{children}</Door>
        </Suspense>
      </main>
      <Notices />
    </div>
  );
}

async function insider() {
  const me = await getMe();
  if (me?.access === "guest") redirect("/me");
  return me;
}
/** Keeps outsiders out of the whole dashboard. It can't check single rooms, because a layout doesn't run again between them: each page calls requireRoom(). */
async function Door({ children }: { children: ReactNode }) {
  // Signed out: the page itself sends them to sign in, because only it knows which address to come back to.
  // The database is away: the page asks again, fails the same way, and error.tsx says so inside the frame. A layout's own error would take the whole screen.
  try { await insider(); } catch (error) { unstable_rethrow(error); }
  return children;
}
async function Menu() {
  let me;
  try { me = await insider(); } catch (error) { unstable_rethrow(error); return <ShellWaiting />; }
  if (!me) return null;
  // Only these reach the browser. The email holds a roll number.
  const { name, avatar } = me;
  return <Shell person={{ name, avatar, role: roleName(me) }} rooms={roomsFor(me)} />;
}
