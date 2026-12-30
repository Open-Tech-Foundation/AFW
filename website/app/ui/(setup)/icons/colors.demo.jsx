function Check({ size }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export default function Colors() {
  return (
    <>
      <span style={{ color: "var(--afw-ui-ink)" }}><Check size={16} /></span>
      <span style={{ color: "var(--afw-ui-accent-text)" }}><Check size={24} /></span>
      <span style={{ fontSize: "2rem" }}><Check size="1em" /></span>
    </>
  );
}
