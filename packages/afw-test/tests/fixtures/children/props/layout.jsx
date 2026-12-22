export default function L(props) { let show = $state(true); return <div><button id="t" onclick={() => show = !show}>t</button>{show && props.children}</div>; }
