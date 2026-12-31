import type { Modifier } from "obsidian";

export interface Hotkey {
  modifiers: Modifier[];
  key: string;
}

export const DEFAULT_HOTKEY: Hotkey = { modifiers: ["Shift"], key: " " };

export function describe({ modifiers, key }: Hotkey): string {
  const name = key === " " ? "Space" : key.length === 1 ? key.toUpperCase() : key;
  return [...modifiers, name].join(" + ");
}

export function isHotkey(x: unknown): x is Hotkey {
  const h = x as Hotkey | null | undefined;
  return typeof h?.key === "string" && h.key !== "" && Array.isArray(h.modifiers);
}

const PICKER_KEYS = [
  "Enter", "Shift+Enter", "Tab", "Escape", "ArrowUp", "ArrowDown",
  "PageUp", "PageDown", "Home", "End", "Ctrl+P", "Ctrl+N",
];

/** Why this key cannot be used, or null if it can. */
export function problemWith({ modifiers, key }: Hotkey): string | null {
  const id = [...modifiers, key.length === 1 ? key.toUpperCase() : key].join("+");
  if (PICKER_KEYS.includes(id)) return "The link picker already uses that key.";

  const onlyShift = modifiers.every((m) => m === "Shift");
  const typesText = key.length === 1 && onlyShift && !(key === " " && modifiers.length > 0);
  return typesText ? "You need that key for typing. Add Ctrl or Alt." : null;
}
