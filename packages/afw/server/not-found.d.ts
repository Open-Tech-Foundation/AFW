/**
 * The 404 for a URL nothing in the app matches: a small HTML page when a browser asks for a
 * page (`GET`/`HEAD` accepting `text/html`), else the text "Not Found".
 */
export function notFoundResponse(request?: Request): Response;
