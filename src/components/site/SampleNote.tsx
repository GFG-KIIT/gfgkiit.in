import styles from "./ui.module.css";

/** Sits beside any list of people while they're still invented, so nobody takes them for real. getPeople() and getAlumni() say when that is. */
export function SampleNote({ children = "Sample names and faces, until the real ones are in." }: { children?: string }) {
  return <p className={styles.sample}>{children}</p>;
}
