import { Button, EmptyState } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <EmptyState
      title="No invoices yet"
      description="Invoices you send to customers show up here."
      icon={
        <svg viewBox="0 0 16 16" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" aria-hidden="true">
          <path d="M2 9l2-6h8l2 6v4H2V9h3.5l1 2h3l1-2H14" />
        </svg>
      }
    >
      <Button variant="filled">Create invoice</Button>
    </EmptyState>
  );
}
