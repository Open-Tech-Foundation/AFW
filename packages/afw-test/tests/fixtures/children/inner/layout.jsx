export default function L(props) { const { children } = props; let show = $state(true); return <div><button id="t" onclick={() => show = !show}>t</button>{show && children}</div>; }
