import { Link, router } from "@opentf/afw";
import Frame from "../Frame.jsx";
export default function Root({ children }) {
  let clicks = $state(0);
  onMount(() => { globalThis.__log?.push("root mount"); return () => globalThis.__log?.push("root cleanup"); });
  return <div id="root"><button id="count" onclick={() => clicks++}>{clicks}</button>
    <Link href="/a" class={router.pathname === "/a" ? "on" : "off"}>a</Link>
    <Link href={router.pathname === "/a" ? "/b" : "/a"}>other</Link>
    <Frame>{children}</Frame></div>;
}
