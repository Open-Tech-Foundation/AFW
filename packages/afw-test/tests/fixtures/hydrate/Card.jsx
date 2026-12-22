export default function Card({ title, children }) {
  let open = $state(true);
  return (
    <section>
      <button onclick={() => (open = !open)}>{title}</button>
      <div hidden={!open}>{children}</div>
    </section>
  );
}
