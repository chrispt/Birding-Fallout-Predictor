// Newer Node versions define their own localStorage and Storage globals, which
// hide the ones jsdom provides. Put jsdom's back.
if (globalThis.jsdom) {
  for (const name of ['localStorage', 'sessionStorage', 'Storage']) {
    Object.defineProperty(globalThis, name, { value: globalThis.jsdom.window[name], configurable: true })
  }
}
