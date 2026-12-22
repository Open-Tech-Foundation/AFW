export function Closed({ children, start = false }) { let open = $state(start); return <section><button class="t" onclick={() => open = !open}>t</button>{open && <div>{children}</div>}</section>; }
export function Counter() { let n = $state(0); return <button class="n" onclick={() => n++}>{n}</button>; }
function Card({ children }) { return <article><Closed>{children}</Closed></article>; }
function User({ name }) { let n = $state(0); return <Closed><button class="n" onclick={() => n++}>{name}{n}</button><Counter /></Closed>; }
function Forwards() { let n = $state(0); return <Card><button class="n" onclick={() => n++}>{n}</button></Card>; }
export default function Host({ name = "a" }) { return <main><h1>kept</h1><User name={name} /><Forwards /><Closed /><Closed start={true}><i>open</i></Closed></main>; }
