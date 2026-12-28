"use client";

import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Search, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { Button } from "@/components/site/ui";
import type { Domain, DomainSlug, Person as Anyone } from "@/lib/content";
import { Cast } from "./Cast";
import styles from "./wall.module.css";

/** `key` is their place in the full list: two people can share a name. */
type Person = Anyone & { key: number };
type Year = NonNullable<Anyone["year"]>;

const years: Year[] = [1, 2, 3, 4];
const ordinal = (y: Year) => ["1st", "2nd", "3rd", "4th"][y - 1];
/** So "Ramírez" is found by "ramirez". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
/** Past this many people the wall changes instantly: moving hundreds of portraits at once is slow and says nothing. */
const LIVELY = 80;
/** Fewer than this many people need no filters: you can see all of them. */
const FINDABLE = 9;
/** Up to this many drops pull together into one piece of metal. */
const MERGE = 24;

const pull = { type: "spring", duration: 0.6, bounce: 0.14 } as const;
const card = Popover.createHandle<Person>();

export function Wall({ people: everyone, domains }: { people: Anyone[]; domains: Domain[] }) {
  const people = everyone.map((p, key): Person => ({ ...p, key }));
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState<DomainSlug | null>(null);
  const [year, setYear] = useState<Year | null>(null);
  const still = useReducedMotion();

  const words = plain(query).split(/\s+/);
  const shown = people.filter((p) => (!domain || p.domain === domain) && (!year || p.year === year) && words.every((w) => plain(p.name).includes(w)));
  const nameOf = (slug: DomainSlug) => domains.find((d) => d.slug === slug)!.name;
  const filtered = Boolean(domain || year || words[0]);
  const small = people.length <= LIVELY;
  const lively = small && !still;
  const Item = (small ? motion.li : "li") as typeof motion.li;
  const merged = filtered && shown.length <= MERGE;
  const size = shown.length > 60 ? "many" : (filtered || people.length < FINDABLE) && shown.length < FINDABLE ? "few" : "some";

  const count = shown.length === 0 ? "Nobody" : shown.length === 1 ? "One person" : `${shown.length} people`;
  const where = [domain && ` in ${nameOf(domain)}`, year && ` in ${ordinal(year)} year`, words[0] && ` called “${query.trim()}”`].filter(Boolean).join(domain && year ? "," : "");

  const clear = () => { setQuery(""); setDomain(null); setYear(null); };

  const drops = shown.map((p) => (
    <Item
      key={p.key}
      data-rank={p.rank}
      {...(small && {
        layout: lively && "position",
        initial: lively && { opacity: 0, scale: 0.5 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.3, transition: { duration: lively ? 0.22 : 0 } },
        transition: pull,
      })}
    >
      <Popover.Trigger handle={card} payload={p} className={styles.person}>
        <span className={styles.drop}><Face person={p} /></span>
        <span className={styles.name}>{p.name}</span>
        {p.rank !== "member" && <span className={styles.role}>{p.role}</span>}
      </Popover.Trigger>
    </Item>
  ));
  // The open spot, at the end of every list that isn't a name search.
  if (!words[0]) drops.push(
    <Item key="you" {...(small && { layout: lively && "position", transition: pull })}>
      <a href="#join" className={styles.person}>
        <span className={styles.drop}><span className={`${styles.face} ${styles.hollow}`}>?</span></span>
        <span className={styles.name}>You</span>
        <span className={styles.role}>Try it on</span>
      </a>
    </Item>,
  );

  return (
    <section id="wall" className={`on-paper ${styles.wall}`}>
      <div className="wrap">
        <div role="status" className={styles.count}>
          <h2 className="t-title">{filtered ? count + where : people.length === 1 ? "One of us so far" : `All ${people.length} passes`}</h2>
        </div>

        {people.length >= FINDABLE && <form role="search" className={styles.tools} onSubmit={(e) => e.preventDefault()}>
          <div className={styles.search}>
            <Search aria-hidden size={20} />
            <input
              type="text" inputMode="search" enterKeyHint="search" autoComplete="off" spellCheck={false}
              aria-label="Search by name" placeholder="Search by name"
              value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            />
            {query && <button type="button" aria-label="Clear the search" onClick={() => setQuery("")}><X aria-hidden size={18} /></button>}
          </div>
          <Chips legend="Year" name="year" value={year} onChange={setYear} options={years.map((y) => [y, ordinal(y)])} />
          <Chips legend="Domain" name="domain" value={domain} onChange={setDomain} options={domains.map((d) => [d.slug, d.name])} />
        </form>}

        <Goo />
        <ul className={styles.people} data-size={size} data-merged={merged || undefined} data-open={people.length < FINDABLE || undefined}>
          {small ? <AnimatePresence initial={false} mode="popLayout">{drops}</AnimatePresence> : drops}
        </ul>

        {shown.length === 0 && <p className="t-lead">{words[0] ? "Check the spelling, or try just the first name." : "So that spot is open, and it could have your face in it."}</p>}
        {filtered && <Button look="clear" className={styles.reset} onClick={clear}>Show everyone</Button>}
      </div>

      <Popover.Root handle={card}>
        {({ payload: p }) => (
          <Popover.Portal>
            <Popover.Positioner sideOffset={10} collisionPadding={16} className={styles.positioner}>
              <Popover.Popup className={styles.card}>
                {p && (
                  <>
                    <Popover.Title className="t-item">{p.name}</Popover.Title>
                    <dl>
                      <div><dt>Role</dt><dd>{p.role}</dd></div>
                      {p.domain && <div><dt>Domain</dt><dd>{nameOf(p.domain)}</dd></div>}
                      {p.year && <div><dt>Year</dt><dd>{ordinal(p.year)}</dd></div>}
                    </dl>
                    {Object.values(p.social).some(Boolean) && (
                      <ul>
                        {Object.entries(p.social).map(([site, href]) => href && <li key={site}><a href={href} target="_blank" rel="noreferrer">{site}</a></li>)}
                      </ul>
                    )}
                    {p.domain && domain !== p.domain && people.length >= FINDABLE && (
                      <Popover.Close className={styles.more} onClick={() => { clear(); setDomain(p.domain ?? null); }}>Everyone in {nameOf(p.domain)}</Popover.Close>
                    )}
                  </>
                )}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        )}
      </Popover.Root>
    </section>
  );
}

/** The portrait, or their initials standing out of the drop when there is no portrait. The ? holds the baseline that lines up drops of every size. */
function Face({ person }: { person: Person }) {
  const [missing, setMissing] = useState(false);
  return (
    <span className={styles.face}>
      <span aria-hidden="true">?</span>
      {missing || !person.avatar ? <Cast name={person.name} /> : (
        <Image
          src={person.avatar} alt="" fill sizes={person.rank === "core" ? "250px" : "190px"}
          onError={() => setMissing(true)}
          // It may have failed before React was listening.
          ref={(img) => { if (img?.complete && !img.naturalWidth) setMissing(true); }}
        />
      )}
    </span>
  );
}

function Chips<T extends string | number>({ legend, name, value, onChange, options }: { legend: string; name: string; value: T | null; onChange: (v: T | null) => void; options: [T, string][] }) {
  return (
    <fieldset className={styles.chips}>
      <legend>{legend}</legend>
      <div>
        {[[null, "All"] as const, ...options].map(([v, label]) => (
          <label key={label}>
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Melts neighbouring drops into one shape, lights that shape, then bends the light through a table so it reads as chrome. */
function Goo() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <filter id="members-goo" x="-4%" y="-4%" width="108%" height="108%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceAlpha" stdDeviation="11" />
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 22 -9" result="body" />
        <feGaussianBlur in="body" stdDeviation="4" />
        <feDiffuseLighting surfaceScale="9" diffuseConstant="1" lightingColor="#fff" result="lit">
          <feDistantLight azimuth="250" elevation="42" />
        </feDiffuseLighting>
        <feComponentTransfer in="lit">
          <feFuncR type="table" tableValues=".07 .2 .62 .93 .55 .8 .98 1 .86" />
          <feFuncG type="table" tableValues=".1 .25 .67 .95 .6 .84 .99 1 .89" />
          <feFuncB type="table" tableValues=".085 .22 .64 .94 .57 .82 .985 1 .87" />
        </feComponentTransfer>
        <feComposite in2="body" operator="in" result="metal" />
        <feMerge>
          <feMergeNode in="metal" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </svg>
  );
}
