export default function Panel({ first, last, log }) {
  let open = $state(false);
  $effect(() => log(`${first} ${last}`));
  return (
    <section>
      <h2>{first} {last}</h2>
      <button onclick={() => (open = !open)}>{open ? "Close" : "Open"}</button>
    </section>
  );
}
