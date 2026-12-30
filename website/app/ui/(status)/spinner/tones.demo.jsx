import { Spinner } from "@opentf/afw-ui";

export default function Tones() {
  return (
    <>
      <Spinner tone="success" label="Checking" />
      <Spinner tone="danger" label="Removing" />
      <span style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
        <Spinner label="" size="sm" /> Loading invoices…
      </span>
    </>
  );
}
