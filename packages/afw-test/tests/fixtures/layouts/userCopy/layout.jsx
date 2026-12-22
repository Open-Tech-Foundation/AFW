export default function User({ params, children }) { const { id } = params; let n = $state(0); return <div id="user"><i onclick={() => n++}>{id}:-:{n}</i>{children}</div>; }
