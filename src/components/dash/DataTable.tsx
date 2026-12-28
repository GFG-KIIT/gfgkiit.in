import Link from "next/link";
import type { ReactNode } from "react";
import { blank } from "./parts";
import styles from "./dash.module.css";

export type Column<Row> = {
  /** The column heading. Also the label beside the value on phones. */
  head: string;
  cell: (row: Row) => ReactNode;
  /** "end" for numbers and money. */
  align?: "end";
  /** Any CSS width, such as "12ch" or "30%". Leave it out and the browser decides. */
  width?: string;
  /** For emails and other text without spaces: may break anywhere, so it can't push the table wide. */
  loose?: boolean;
  /** On phones: "beside" puts it next to the name without its label (for a Status), "hide" drops it. */
  phone?: "beside" | "hide";
};

/**
 * One table for every list. The first column names the row. A real table on wide screens, stacked rows on phones.
 * Render it from a server component: `cell`, `rowKey`, `href` and `actions` are functions and can't cross to the browser.
 */
export function DataTable<Row>({ caption, columns, rows, rowKey, href, actions, empty }: {
  /** Says what the table holds. Read out by screen readers, not shown. */
  caption: string;
  columns: Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Where the row's name leads. */
  href?: (row: Row) => string | undefined;
  /** Buttons at the end of the row. */
  actions?: (row: Row) => ReactNode;
  /** Shown instead of the table when there are no rows. Use <Empty>. */
  empty: ReactNode;
}) {
  if (!rows.length) return <div className={styles.sheet}>{empty}</div>;
  // The roles are written out because changing `display` for phones makes some browsers forget they are a table.
  return (
    <div className={styles.sheet}>
      <table className={styles.table} role="table">
        <caption className="sr-only">{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((c) => <th key={c.head} role="columnheader" scope="col" data-align={c.align} style={{ width: c.width }}>{c.head}</th>)}
            {actions && <th role="columnheader" scope="col"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => {
            const to = href?.(row);
            return (
              <tr key={rowKey(row)} role="row">
                {columns.map((c, i) => {
                  const inside = c.cell(row);
                  if (i === 0) return <th key={c.head} role="rowheader" scope="row">{to ? <Link href={to}>{inside}</Link> : inside}</th>;
                  return <td key={c.head} role="cell" data-align={c.align} data-loose={c.loose} data-phone={c.phone} data-label={c.head} data-blank={blank(inside) || undefined}><div>{inside}</div></td>;
                })}
                {actions && <td role="cell" data-actions><div>{actions(row)}</div></td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
