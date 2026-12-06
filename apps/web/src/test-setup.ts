import '@testing-library/jest-dom';

// Node 26 exposes an unbacked experimental localStorage object unless --localstorage-file is set;
// ensure jsdom / Vitest workers always have a functional Storage implementation.
function ensureWorkingStorage(name: 'localStorage' | 'sessionStorage') {
  const existing = globalThis[name] as Partial<Storage> | undefined;
  if (existing && typeof existing.getItem === 'function' && typeof existing.clear === 'function') {
    return;
  }

  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };

  Object.defineProperty(globalThis, name, {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, name, {
      value: mockStorage,
      configurable: true,
      writable: true,
    });
  }
}

ensureWorkingStorage('localStorage');
ensureWorkingStorage('sessionStorage');

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
