// The web is served through Home Assistant's ingress proxy, which forwards
// /api/ingress/parrilla/* unchanged, so the app lives under that path everywhere.
// next.config.ts uses it as basePath; Next adds it to links and its own files, but
// not to fetch() or to files loaded by URL, which go through withBasePath().
export const BASE_PATH = '/api/ingress/parrilla'

export const withBasePath = (path: string) => `${BASE_PATH}${path}`
