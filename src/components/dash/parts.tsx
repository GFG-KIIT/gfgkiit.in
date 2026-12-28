import type { ComponentProps, ReactNode } from "react";
import { Button as SiteButton, ButtonLink as SiteLink } from "@/components/site/ui";
import styles from "./dash.module.css";

export type ButtonLook = {
  /** solid: the one main action on the page. clear: everything else. quiet: underlined text. */
  look?: "solid" | "clear" | "quiet";
  /** For rows and toolbars. Still 44px tall on phones. */
  small?: boolean;
  /** For something that removes or cancels. */
  bad?: boolean;
};
const dress = ({ look = "solid", small, bad }: ButtonLook, extra = "") => [styles.button, styles[look], small && styles.small, bad && styles.bad, extra].filter(Boolean).join(" ");

/** The site's button with the glass and shadow taken off. */
export function Button({ look, small, bad, className, ...rest }: Omit<ComponentProps<"button">, "ref"> & ButtonLook) {
  return <SiteButton type="button" look={look} className={dress({ look, small, bad }, className)} {...rest} />;
}
export function ButtonLink({ look, small, bad, className, ...rest }: ComponentProps<typeof SiteLink> & ButtonLook) {
  return <SiteLink look={look} className={dress({ look, small, bad }, className)} {...rest} />;
}

export function PageHead({ title, line, actions, back }: { title: ReactNode; line?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className={styles.head}>
      <div>
        {back && <SiteLink look="quiet" href={back.href} className={styles.back}>Back to {back.label}</SiteLink>}
        <h1>{title}</h1>
        {line && <p>{line}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}

/** A sheet of paper for one form or one group of facts. Tables don't need one; they bring their own. */
export function Panel({ title, line, actions, children }: { title?: ReactNode; line?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.panel}>
      {(title || actions) && (
        <div className={styles.panelHead}>
          <div>
            {title && <h2>{title}</h2>}
            {line && <p>{line}</p>}
          </div>
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Search, tabs and filters above a list. `end` sits on the far side: a count, or an export link. */
export function Toolbar({ children, end }: { children?: ReactNode; end?: ReactNode }) {
  return (
    <div className={styles.toolbar}>
      {children}
      {end && <div className={styles.toolbarEnd}>{end}</div>}
    </div>
  );
}

/** Even vertical space, for when children sit inside your own wrapper. The page itself is already a stack. */
export const Stack = ({ children }: { children: ReactNode }) => <div className={styles.stack}>{children}</div>;
/** The work on the left, what you need to know beside it. One column on phones, main part first unless `sideFirst`. */
export function Split({ children, side, sideFirst }: { children: ReactNode; side: ReactNode; /** For when the side is what people need to read before they act. */ sideFirst?: boolean }) {
  return (
    <div className={styles.splitBox}>
      <div className={styles.split} data-side-first={sideFirst || undefined}>
        <Stack>{children}</Stack>
        <Stack>{side}</Stack>
      </div>
    </div>
  );
}

/** Nothing here yet. The line says what to do about it. */
export function Empty({ title, children, action, whole }: { title: ReactNode; children?: ReactNode; action?: ReactNode; /** It is the whole page, so its title is the page's heading. */ whole?: boolean }) {
  const Title = whole ? "h1" : "h2";
  return (
    <div className={styles.empty} data-whole={whole}>
      <Title>{title}</Title>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export type Tone = "plain" | "good" | "waiting" | "bad";
export const Status = ({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) => <span className={styles.status} data-tone={tone}>{children}</span>;

/** A sentence the reader needs before they act. */
export const Note = ({ tone = "plain", children }: { tone?: "plain" | "bad"; children: ReactNode }) => <div className={styles.note} data-tone={tone}>{children}</div>;

/** A few numbers in one line of reading: "42 coming, 18 checked in". */
export const FactRow = ({ children }: { children: ReactNode }) => <ul className={styles.facts}>{children}</ul>;
export const Fact = ({ value, children }: { value: ReactNode; children: ReactNode }) => <li><strong>{value}</strong> {children}</li>;

/** Label and value, for a detail page. Items without a value are left out. */
export function Pairs({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className={styles.pairs}>
      {items.filter((i) => !blank(i.value)).map((i) => (
        <div key={i.label}>
          <dt>{i.label}</dt>
          <dd>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
export const blank = (v: ReactNode) => v === null || v === undefined || v === "" || typeof v === "boolean";

/** Still bars where a list is about to be. Appears only if the wait is long enough to notice. */
export function Loading({ rows = 6, head = true, label = "Loading" }: { rows?: number; head?: boolean; label?: string }) {
  return (
    <div className={styles.loading} role="status">
      <span className="sr-only">{label}</span>
      {head && <i data-head />}
      <div aria-hidden="true">{Array.from({ length: rows }, (_, i) => <i key={i} style={{ width: `${[62, 48, 71, 55, 66, 42][i % 6]}%` }} />)}</div>
    </div>
  );
}
