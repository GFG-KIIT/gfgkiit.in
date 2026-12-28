"use client";
import { Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useTransition } from "react";
import { ButtonLink } from "./parts";
import styles from "./dash.module.css";

/** Builds this page's address with one search param changed and the others kept. Any change but `page` goes back to page one. */
function useHref() {
  const path = usePathname();
  const params = useSearchParams();
  return (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (name !== "page") next.delete("page");
    if (value) next.set(name, value);
    else next.delete(name);
    const query = next.toString();
    return query ? `${path}?${query}` : path;
  };
}

type Count = { count?: number };
type Tabs =
  /** Tabs that change one search param. Give the first tab the value "". */
  | { param: string; items: ({ value: string; label: string } & Count)[] }
  /** Tabs that are pages of their own. They look different, so a row of filters can follow. */
  | { param?: undefined; items: ({ href: string; label: string } & Count)[] };

export function LinkTabs({ label, ...tabs }: { /** Names the group for screen readers, such as "Which events". */ label: string } & Tabs) {
  const path = usePathname();
  const params = useSearchParams();
  const hrefFor = useHref();
  const items = tabs.param !== undefined
    ? tabs.items.map((t) => ({ ...t, href: hrefFor(tabs.param, t.value), on: (params.get(tabs.param) ?? "") === t.value }))
    : tabs.items.map((t) => ({ ...t, on: path === t.href }));
  return (
    <nav className={styles.tabs} data-pages={tabs.param === undefined || undefined} aria-label={label}>
      {items.map((t) => (
        <Link key={t.label} href={t.href} scroll={false} aria-current={t.on ? "page" : undefined}>
          {t.label}
          {t.count !== undefined && <span>{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Filters as you type by setting ?q=. Read it on the server with oneParam(). */
export function SearchBox({ label, param = "q", placeholder }: { /** Such as "Search people". Read out, and shown as the placeholder. */ label: string; param?: string; placeholder?: string }) {
  const id = useId();
  const router = useRouter();
  const hrefFor = useHref();
  const current = useSearchParams().get(param) ?? "";
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [busy, start] = useTransition();

  // Follow the back button and cleared filters, but never overwrite someone who is typing.
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = current;
  }, [current]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const go = (wait: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const value = input.current?.value.trim() ?? "";
      if (value !== current) start(() => router.replace(hrefFor(param, value), { scroll: false }));
    }, wait);
  };
  return (
    <form role="search" className={styles.search} data-busy={busy || undefined} onSubmit={(e) => { e.preventDefault(); go(0); }}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search size={18} aria-hidden="true" />
      <input id={id} ref={input} type="search" name={param} defaultValue={current} placeholder={placeholder ?? label} autoComplete="off" enterKeyHint="search" onChange={() => go(250)} />
      <button type="button" aria-label="Clear the search" onClick={() => { if (input.current) { input.current.value = ""; input.current.focus(); go(0); } }}><X size={18} aria-hidden="true" /></button>
    </form>
  );
}

/** One search param as a native select, for lists too long for tabs, such as domains. The first option means "no filter". */
export function FilterSelect({ label, param, all, options }: { label: string; param: string; /** The words for no filter, such as "All domains". */ all: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const hrefFor = useHref();
  const current = useSearchParams().get(param) ?? "";
  const [busy, start] = useTransition();
  return (
    <select className={styles.filter} aria-label={label} aria-busy={busy} key={current} defaultValue={current} onChange={(e) => { const { value } = e.target; start(() => router.replace(hrefFor(param, value), { scroll: false })); }}>
      <option value="">{all}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** Previous and next through ?page=. Shows nothing when everything fits on one page. */
export function Pager({ total, per }: { total: number; per: number }) {
  const hrefFor = useHref();
  const pages = Math.ceil(total / per);
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(useSearchParams().get("page"))) || 1));
  if (pages < 2) return null;
  return (
    <nav className={styles.pager} aria-label="Pages">
      <p>{(page - 1) * per + 1} to {Math.min(total, page * per)} of {total}</p>
      {page > 1 && <ButtonLink look="clear" small href={hrefFor("page", page === 2 ? "" : String(page - 1))}>Previous</ButtonLink>}
      {page < pages && <ButtonLink look="clear" small href={hrefFor("page", String(page + 1))}>Next</ButtonLink>}
    </nav>
  );
}
