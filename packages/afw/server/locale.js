// The locale prefix of a request path (docs/I18N.md §2), for the server steps that match
// URLs against folders: middleware scopes and route loaders.

import { i18nLocales } from "../runtime/router.js";

/**
 * A `(path) => { locale, path }` that takes a non-default locale prefix off `path`.
 *
 * Without `i18n` it uses the locales the router has (`configureI18n`), read per call, as
 * page modules may set them after this runs. The router serves `/fr/admin` as `/admin`
 * then, so a guard that did not know the locales would let that page through.
 */
export function localeSplitter(i18n) {
  const own = i18n && Array.isArray(i18n.locales) && i18n.locales.length ? i18n : null;
  return (path) => {
    const config = own ?? i18nLocales();
    if (!config) return { locale: null, path };
    const defaultLocale = config.defaultLocale ?? config.locales[0];
    const m = path.match(/^\/([^/]+)(\/.*|)$/);
    if (m && m[1] !== defaultLocale && config.locales.includes(m[1])) return { locale: m[1], path: m[2] || "/" };
    return { locale: defaultLocale, path };
  };
}
