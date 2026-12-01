/** App version from package.json (injected by Vite's define; 'dev' when served unbundled). */
// eslint-disable-next-line no-undef
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
