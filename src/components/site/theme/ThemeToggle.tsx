"use client";
import { Moon, Sun } from "lucide-react";
import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { isDark, onTheme, keepBar, pourTheme, wake } from "./theme";
import styles from "./theme.module.css";

/** The light switch. Which picture shows is up to CSS, because the page is painted before React knows. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const dark = useSyncExternalStore(onTheme, isDark, () => true);
  // When the server fails, the browser draws the whole page itself, and the script in <head> never ran.
  useLayoutEffect(wake, []);
  useEffect(keepBar, []);
  return (
    <button
      type="button"
      className={`${styles.toggle} ${className}`}
      aria-label="Dark mode"
      aria-pressed={dark}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        pourTheme(!isDark(), box.left + box.width / 2, box.top + box.height / 2);
      }}
    >
      <Moon size={20} aria-hidden="true" />
      <Sun size={20} aria-hidden="true" />
    </button>
  );
}
