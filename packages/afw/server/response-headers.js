/**
 * `res` after `edit(headers)`: the same response, or a copy when its headers are read-only (a
 * fetched response, `Response.redirect()`). Status 0 (`Response.error()`) and 101 (a WebSocket)
 * cannot be copied, and pass through.
 */
export function editHeaders(res, edit) {
  if (res.status < 200) return res;
  try {
    edit(res.headers);
    return res;
  } catch {
    const copy = new Response(res.body, res);
    edit(copy.headers);
    return copy;
  }
}
