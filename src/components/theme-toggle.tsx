"use client";

import { useEffect, useState } from "react";

export function ThemeToggle({ className = "", variant = "icon" }: { className?: string; variant?: "icon" | "selector" }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const syncTheme = () => setDark(document.documentElement.classList.contains("dark"));
    syncTheme();
    // Keep the header and mobile sidebar controls synchronized when either changes the theme.
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  function applyTheme(next: boolean) {
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("c21-theme", next ? "dark" : "light");
    setDark(next);
  }

  function toggleTheme() {
    applyTheme(!document.documentElement.classList.contains("dark"));
  }

  if (variant === "selector") {
    return <div className={className}>
      <p className="mb-2.5 text-xs font-semibold text-ink-soft dark:text-carbon-200">Apariencia</p>
      <div role="group" aria-label="Elegir apariencia" className="grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200 bg-stone-100/80 p-1.5 dark:border-white/10 dark:bg-black/20">
        {([false, true] as const).map((isDark) => <button key={String(isDark)} type="button" aria-pressed={dark === isDark} onClick={() => applyTheme(isDark)}
          className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg border px-2 py-2.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 motion-reduce:transition-none ${dark === isDark ? "border-gold-400 bg-white text-gold-700 shadow-sm dark:border-gold-300/50 dark:bg-gold-500/20 dark:text-gold-100" : "border-transparent text-ink-mute hover:bg-white/70 dark:text-carbon-300 dark:hover:bg-white/5"}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">{isDark ? <path d="M20.2 15.4A8.3 8.3 0 0 1 8.6 3.8 8.4 8.4 0 1 0 20.2 15.4Z" /> : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>}</svg>
          {isDark ? "Oscuro" : "Claro"}
        </button>)}
      </div>
    </div>;
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? "Activar tema claro" : "Activar tema oscuro"}
      title={dark ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-white text-ink-soft transition hover:border-gold-500 hover:text-ink dark:border-carbon-700 dark:bg-carbon-900 dark:text-carbon-300 dark:hover:text-white ${className}`}
    >
      {dark ? (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.7">
          <circle cx="12" cy="12" r="4" /><path strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        </svg>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.7">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.2 15.4A8.3 8.3 0 0 1 8.6 3.8 8.4 8.4 0 1 0 20.2 15.4Z" />
        </svg>
      )}
    </button>
  );
}
