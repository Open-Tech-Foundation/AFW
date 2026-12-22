// A body over the server's own limit. ES-Runtime refuses one that declares its size before
// the app runs, but a streamed body only fails while it is read (`serve({ maxRequestBodySize })`):
// a handler that lets that error through means "too large", not a fault of its own.
export const isBodyTooLarge = (error) => error?.code === "ERR_BODY_TOO_LARGE";

/** The answer to it. */
export const bodyTooLarge = () => Response.json({ error: "Payload Too Large" }, { status: 413 });
