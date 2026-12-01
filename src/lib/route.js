/** Normalise a location hash like "#/tools/hash/" to a route path "/tools/hash". */
export const routePath = (hashText) => `/${String(hashText ?? '').replace(/^#?\/*/, '').replace(/\/+$/, '')}`;
