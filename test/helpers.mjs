// A tiny fake DOM, just enough for the motion modules.
export function fakeEl(attrs = {}, rect = { top: 0, height: 100 }) {
  const a = new Map(Object.entries(attrs));
  const props = new Map();
  const listeners = new Map();
  const el = {
    nodeType: 1, children: [], _rect: { ...rect },
    getAttribute: (k) => (a.has(k) ? a.get(k) : null),
    setAttribute: (k, v) => a.set(k, String(v)),
    removeAttribute: (k) => a.delete(k),
    hasAttribute: (k) => a.has(k),
    matches: () => false,
    querySelectorAll: () => [],
    getBoundingClientRect() { return { top: this._rect.top, bottom: this._rect.top + this._rect.height, height: this._rect.height }; },
    style: {
      setProperty: (k, v) => props.set(k, String(v)),
      removeProperty: (k) => props.delete(k),
      getPropertyValue: (k) => props.get(k),
    },
    _props: props, _attrs: a, _listeners: listeners,
    addEventListener: (t, fn) => { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
    removeEventListener: (t, fn) => listeners.get(t)?.delete(fn),
    dispatch(type, ev = {}) {
      const e = { pointerId: 1, pointerType: 'touch', button: 0, clientX: 0, clientY: 0, timeStamp: 0, preventDefault() {}, ...ev };
      listeners.get(type)?.forEach((fn) => fn(e));
    },
    listenerCount: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
  };
  return el;
}

/** Install a fake window/document with a manual requestAnimationFrame. */
export function installEnv({ reduced = false, height = 800 } = {}) {
  const html = fakeEl();
  const win = fakeEl();
  const queue = [];
  let nextId = 1;
  globalThis.window = Object.assign(win, { innerHeight: height, matchMedia: () => ({ matches: reduced }) });
  globalThis.document = {
    documentElement: html, body: fakeEl(),
    querySelectorAll: () => [], querySelector: () => null,
  };
  globalThis.requestAnimationFrame = (cb) => { const id = nextId++; queue.push({ id, cb }); return id; };
  globalThis.cancelAnimationFrame = (id) => { const i = queue.findIndex((q) => q.id === id); if (i >= 0) queue.splice(i, 1); };
  globalThis.IntersectionObserver = undefined;
  globalThis.MutationObserver = undefined;
  return {
    html, win,
    pending: () => queue.length,
    /** Run the frames queued so far, at timestamp ts. */
    frame(ts) { const run = queue.splice(0); run.forEach((q) => q.cb(ts)); },
  };
}

export function removeEnv() {
  for (const k of ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'IntersectionObserver', 'MutationObserver']) delete globalThis[k];
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
