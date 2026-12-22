import { Closed } from "../Closed.jsx";
export default function P({ log }) { let n = $state(0); onMount(() => { log?.("mount"); return () => log?.("cleanup"); }); return <div><Closed><button class="n" onclick={() => n++}>{n}</button></Closed></div>; }
