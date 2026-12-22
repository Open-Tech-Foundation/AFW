import { router } from "@opentf/afw";
export default function Frag() { let more = $state(false); return <>{more && <b class="more">more</b>}<h1 onclick={() => more = true}>{router.pathname}</h1>{more && <b class="more">more</b>}</>; }
