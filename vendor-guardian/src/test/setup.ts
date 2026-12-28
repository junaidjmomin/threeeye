/// <reference types="vitest/globals" />
import "@testing-library/jest-dom";
import { beforeEach, vi } from "vitest";

// Keep browser storage deterministic rather than inheriting Node's host storage.
const entries = new Map<string, string>();
const storage: Storage = {
  get length() { return entries.size; },
  clear: () => entries.clear(),
  getItem: (key) => entries.get(key) ?? null,
  key: (index) => [...entries.keys()][index] ?? null,
  removeItem: (key) => { entries.delete(key); },
  setItem: (key, value) => { entries.set(String(key), String(value)); },
};
vi.stubGlobal("localStorage", storage);
beforeEach(() => storage.clear());

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
