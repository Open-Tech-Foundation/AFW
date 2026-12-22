export default function L({ children }) { let show = $state(true); return <div><button id="t" onclick={() => show = !show}>t</button>{show ? children : <i>hidden</i>}</div>; }
