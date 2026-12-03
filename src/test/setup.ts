import "@testing-library/jest-dom/vitest";

const storageData = new Map<string, string>();
const fallbackStorage = Object.create(null) as Storage;
Object.defineProperties(fallbackStorage, {
  length: { configurable: true, get: () => storageData.size },
  clear: { value: () => {
    for (const key of storageData.keys()) delete (fallbackStorage as unknown as Record<string, unknown>)[key];
    storageData.clear();
  } },
  getItem: { value: (key: string) => storageData.get(String(key)) ?? null },
  key: { value: (index: number) => Array.from(storageData.keys())[index] ?? null },
  removeItem: { value: (key: string) => {
    storageData.delete(String(key));
    delete (fallbackStorage as unknown as Record<string, unknown>)[String(key)];
  } },
  setItem: { value: (key: string, value: string) => {
    const normalizedKey = String(key);
    const normalizedValue = String(value);
    storageData.set(normalizedKey, normalizedValue);
    Object.defineProperty(fallbackStorage, normalizedKey, { configurable: true, enumerable: true, writable: true, value: normalizedValue });
  } },
});
const testStorage = window.localStorage ?? fallbackStorage;
Object.defineProperty(window, "localStorage", { configurable: true, value: testStorage });
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: testStorage,
});

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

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
