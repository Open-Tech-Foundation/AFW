let onServer = true;

// Renders a different element in the browser, as `typeof window` or a clock does in an app.
export default function Mismatch() {
  const server = onServer;
  onServer = false;
  return <div>{server ? <b>server</b> : <i>client</i>}</div>;
}

export function Nested() {
  return <section><Mismatch /></section>;
}

export function reset() {
  onServer = true;
}
