export default function Risky() { if (globalThis.__broken) throw new Error("risky"); return <u id="risky">fine</u>; }
