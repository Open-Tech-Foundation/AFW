import Toggle from "./Toggle.jsx";

export default function Conditional() {
  let items = $state([{ id: 1, t: "a" }, { id: 2, t: "b" }]);
  let user = $state({ name: "Ada", v: 1 });
  return (
    <div>
      <button onclick={() => (items = [...items, { id: items.length + 1, t: "n" }])}>Add</button>
      <button onclick={() => (items = [])}>Clear</button>
      <button onclick={() => (user = { ...user, v: user.v + 1 })}>Bump</button>
      <button onclick={() => (user = null)}>Sign out</button>
      {items.length === 0 ? <p>Empty</p> : (
        <ul>{items.map((i) => <li key={i.id}><input aria-label={`edit ${i.t}`} /></li>)}</ul>
      )}
      {user && <Toggle title={`Profile ${user.name}`}><span>v{user.v}</span></Toggle>}
    </div>
  );
}
