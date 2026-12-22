export default function P() { let n = $state(0); return <p id="page"><button id="n" onclick={() => n++}>{n}</button></p>; }
