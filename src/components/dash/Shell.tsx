"use client";
import { Building2, CalendarDays, Download, FileBadge, History, House, Images, IndianRupee, KeyRound, ListChecks, LogOut, Mail, Menu, Network, PanelsTopLeft, QrCode, ScanLine, UserPlus, Users, UsersRound, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Logo } from "@/components/site/Logo";
import { ThemeToggle } from "@/components/site/theme/ThemeToggle";
import type { Room } from "@/lib/access";
import { Avatar } from "./Avatar";
import styles from "./shell.module.css";

type Person = { name: string; /** "Web lead", "Vice president". */ role: string; avatar: string | null };
const icons: Record<string, LucideIcon> = {
  "/dashboard": House,
  "/dashboard/events": CalendarDays,
  "/dashboard/scan": ScanLine,
  "/dashboard/photos": Images,
  "/dashboard/messages": Mail,
  "/dashboard/tasks": ListChecks,
  "/dashboard/meetings": UsersRound,
  "/dashboard/domains": Network,
  "/dashboard/people": Users,
  "/dashboard/recruitment": UserPlus,
  "/dashboard/certificates": FileBadge,
  "/dashboard/sponsors": Building2,
  "/dashboard/money": IndianRupee,
  "/dashboard/downloads": Download,
  "/dashboard/handover": KeyRound,
  "/dashboard/content": PanelsTopLeft,
  "/dashboard/history": History,
};
/** What the bar at the bottom of a phone offers first. The first three this person may open are shown. */
const handy = ["/dashboard/events", "/dashboard/scan", "/dashboard/tasks", "/dashboard/meetings", "/dashboard/domains"];

const Brand = () => (
  <Link href="/dashboard" className={styles.brand}>
    <Logo />
    GFG KIIT
  </Link>
);

/** The mark and the light switch: the top of the sidebar, or of the page on a phone. */
const Top = ({ className }: { className?: string }) => <div className={`${styles.top} ${className ?? ""}`}><Brand /><ThemeToggle /></div>;

/** The sidebar on wide screens. On phones, a bar under the thumb whose last button opens the same list. */
export function Shell({ person, rooms }: { person: Person; rooms: Room[] }) {
  const path = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  // "page" for the room itself, "true" for a page deeper inside it.
  const here = (href: string) => (path === href ? "page" : href !== "/dashboard" && path.startsWith(`${href}/`) ? "true" : undefined);
  const quick = handy.flatMap((href) => rooms.find((r) => r.href === href) ?? []).slice(0, 3);
  const menu = (id: string) => <RoomList id={id} rooms={rooms} here={here} onPick={close} />;
  return (
    <>
      <Top className={styles.phone} />
      <div className={styles.rail}>
        <Top />
        {menu("rail")}
        <div className={styles.you}>
          <Name person={person} />
          <Exits />
        </div>
      </div>

      <nav className={styles.bar} aria-label="Quick links">
        {quick.map((r) => {
          const Icon = icons[r.href];
          return <Link key={r.href} href={r.href} aria-current={here(r.href)}><Icon size={22} aria-hidden="true" />{r.label}</Link>;
        })}
        <button type="button" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}><Menu size={22} aria-hidden="true" />Menu</button>
      </nav>
      <dialog ref={sheet} className={styles.sheet} aria-label="Menu" onClick={(e) => e.target === e.currentTarget && close()}>
        <div>
          <Name person={person} />
          {menu("sheet")}
          <Exits onPick={close} />
          <button type="button" className={styles.close} onClick={close}><X size={20} aria-hidden="true" />Close menu</button>
        </div>
      </dialog>
    </>
  );
}

function RoomList({ id, rooms, here, onPick }: { id: string; rooms: Room[]; here: (href: string) => "page" | "true" | undefined; onPick: () => void }) {
  const link = (href: string, label: string) => {
    const Icon = icons[href];
    return <li key={href}><Link href={href} aria-current={here(href)} onClick={onPick}>{Icon && <Icon size={18} aria-hidden="true" />}{label}</Link></li>;
  };
  const groups = [...new Set(rooms.map((r) => r.group))];
  return (
    <nav className={styles.rooms} aria-label="Dashboard">
      <ul>{link("/dashboard", "Overview")}</ul>
      {groups.map((group, i) => (
        <div key={group}>
          <p id={`${id}-${i}`}>{group}</p>
          <ul aria-labelledby={`${id}-${i}`}>{rooms.filter((r) => r.group === group).map((r) => link(r.href, r.label))}</ul>
        </div>
      ))}
    </nav>
  );
}

const Name = ({ person }: { person: Person }) => (
  <div className={styles.person}>
    <Avatar name={person.name} src={person.avatar} size={38} />
    <p><strong>{person.name}</strong><span>{person.role}</span></p>
  </div>
);
const Exits = ({ onPick }: { onPick?: () => void }) => (
  <div className={styles.exits}>
    <Link href="/me" onClick={onPick}><QrCode size={18} aria-hidden="true" />My pass</Link>
    <Link href="/" onClick={onPick}><Logo />Back to the site</Link>
    <form action="/auth/sign-out" method="post"><button type="submit"><LogOut size={18} aria-hidden="true" />Sign out</button></form>
  </div>
);

/** The same frame, empty, while we find out who is asking. */
export const ShellWaiting = () => (
  <>
    <Top className={styles.phone} />
    <div className={styles.rail}><Top /></div>
    <div className={styles.bar} />
  </>
);
