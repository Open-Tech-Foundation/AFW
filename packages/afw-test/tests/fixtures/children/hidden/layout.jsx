export default function L({ children }) { let show = $state(false); return <div><button id="t" onclick={() => show = !show}>t</button>{show && children}</div>; }
