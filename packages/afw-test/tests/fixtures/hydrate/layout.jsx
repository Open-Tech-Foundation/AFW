export default function Layout({ children }) {
  let open = $state(false);
  return (
    <div>
      <nav><button onclick={() => (open = !open)}>{open ? "close" : "menu"}</button></nav>
      {children}
    </div>
  );
}
