// The frame of a live demo on a package's pages, and the panel that shows a form's state in it.
export default function PackageDemo({ children }) {
  return <div class="pkg-demo ui-demo-stage">{children}</div>;
}

export function StatePanel({ label, value }) {
  return <pre class="pkg-state" tabindex="0" role="region" aria-label={label}>{JSON.stringify(value, null, 2)}</pre>;
}
