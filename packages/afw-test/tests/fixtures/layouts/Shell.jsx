export default function Shell({ children }) { let open = $state(true); return <div><button id="toggle" onclick={() => open = !open}>t</button>{open && <main>{children}</main>}</div>; }
