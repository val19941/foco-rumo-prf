import { fireEvent, render, cleanup, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, ThemeToggle } from "@/components/app/ThemeProvider";

describe("Device appearance", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("starts with the device preference when no choice has been saved", async () => {
    render(<ThemeProvider><ThemeToggle /></ThemeProvider>);
    await waitFor(() => expect(localStorage.getItem("focusstudy-theme")).toBe("dark"));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("saves a manual choice and restores it independently of the system preference", async () => {
    const first = render(<ThemeProvider><ThemeToggle /></ThemeProvider>);
    fireEvent.click(first.getByRole("button"));
    await waitFor(() => expect(localStorage.getItem("focusstudy-theme")).toBe("light"));
    first.unmount();
    render(<ThemeProvider><ThemeToggle /></ThemeProvider>);
    await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(false));
    expect(localStorage.getItem("focusstudy-theme")).toBe("light");
  });
});