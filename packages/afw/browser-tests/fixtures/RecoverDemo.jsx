export default function RecoverDemo() {
  let user = $state({ name: "ann" });
  const name = $derived(user.name.toUpperCase());
  return (
    <div>
      <p data-testid="name">{name}</p>
      <button data-testid="out" onclick={() => (user = null)}>sign out</button>
      <button data-testid="in" onclick={() => (user = { name: "bob" })}>sign in</button>
    </div>
  );
}
