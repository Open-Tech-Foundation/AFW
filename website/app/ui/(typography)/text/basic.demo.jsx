import { Heading, Stack, Text } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Stack gap="sm">
      <Heading level={3} size="2xl">Billing</Heading>
      <Text tone="muted">Invoices are sent on the 1st of each month.</Text>
      <Text weight="semibold">Next invoice: $29.00</Text>
    </Stack>
  );
}
