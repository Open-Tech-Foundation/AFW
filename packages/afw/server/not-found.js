// The answer for a URL nothing in the app matches, when the app has no `404.jsx`: a small
// self-contained page for a browser, text for everything else (`fetch`, curl, an <img>).

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex">
<title>Page not found</title>
<style>
:root { color-scheme: light dark; font: 1rem/1.5 system-ui, sans-serif; }
body { min-height: 100vh; min-height: 100dvh; margin: 0; display: grid; place-content: center; padding: 1.5rem; box-sizing: border-box; text-align: center; }
h1 { margin: 0; font-size: 1.5rem; }
p { margin: .5rem 0 0; }
</style>
</head>
<body>
<main>
<h1>Page not found</h1>
<p>There is no page at this address.</p>
<p><a href="/">Go to the home page</a></p>
</main>
</body>
</html>
`;

/** A 404 response: an HTML page when `request` is a browser asking for one, else text. */
export function notFoundResponse(request) {
  const method = request?.method?.toUpperCase() ?? "GET";
  const page = (method === "GET" || method === "HEAD") && (request?.headers.get("accept") ?? "").includes("text/html");
  return new Response(method === "HEAD" ? null : page ? PAGE : "Not Found", {
    status: 404,
    headers: { "content-type": `text/${page ? "html" : "plain"}; charset=utf-8`, "cache-control": "no-cache", vary: "accept" },
  });
}
