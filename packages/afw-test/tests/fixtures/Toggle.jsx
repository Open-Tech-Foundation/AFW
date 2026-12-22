export default function Toggle({ title, children }) {
  let open = $state(false);
  return (
    <div>
      <button aria-expanded={open} onclick={() => (open = !open)}>{title}</button>
      {open && <div class="body">{children}</div>}
    </div>
  );
}
