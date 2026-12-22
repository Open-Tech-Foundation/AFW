import { ErrorBoundary } from "@opentf/afw";
export default function Bounded({ children }) { let n = $state(0); return <div><b id="n" onclick={() => n++}>{n}</b><ErrorBoundary fallback={(e, reset) => <button id="retry" onclick={reset}>{e.message}</button>}>{children}</ErrorBoundary></div>; }
