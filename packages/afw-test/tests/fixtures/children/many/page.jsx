export default function P() { let n = $state(0); return <><button id="n" onclick={() => n++}>{n}</button>{n > 0 && <u>more</u>}</>; }
