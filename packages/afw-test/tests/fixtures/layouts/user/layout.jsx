export default function User(props) { let n = $state(0); return <div id="user"><i onclick={() => n++}>{props.params.id}:{props.query.tab ?? "-"}:{n}</i>{props.children}</div>; }
