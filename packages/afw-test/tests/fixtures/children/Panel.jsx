export function Panel({ children }) { let show = $state(true); return <section><button id="t" onclick={() => show = !show}>t</button>{show && children}</section>; }
export default function Host() { let n = $state(0); let open = $state(true); return <Panel><button id="n" onclick={() => n++}>{n}</button>{open && <><i>a</i><i>b</i></>}<button id="o" onclick={() => open = !open}>o</button></Panel>; }
