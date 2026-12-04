import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

type Theme = "light" | "dark";
const ThemeContext = createContext({ dark: false, toggle: () => {} });
const STORAGE_KEY = "focusstudy-theme";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch { /* Storage may be unavailable. */ }
    setTheme(saved === "dark" || saved === "light" ? saved : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
    try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* The current theme still works. */ }
  }, [theme, ready]);

  return <ThemeContext.Provider value={{ dark: theme === "dark", toggle: () => setTheme((current) => current === "dark" ? "light" : "dark") }}>{children}</ThemeContext.Provider>;
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { dark, toggle } = useContext(ThemeContext);
  const label = dark ? "Ativar modo claro" : "Ativar modo noturno";
  return (
    <Button type="button" variant="ghost" size={compact ? "icon" : "default"} onClick={toggle} aria-label={label} title={label} aria-pressed={dark} className={compact ? "shrink-0" : "mt-4 w-full justify-start gap-3"}>
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      {!compact && <span>{dark ? "Modo claro" : "Modo noturno"}</span>}
    </Button>
  );
}