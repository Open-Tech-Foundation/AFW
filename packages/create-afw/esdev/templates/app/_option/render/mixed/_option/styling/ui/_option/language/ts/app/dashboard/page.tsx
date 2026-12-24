import { router } from "@opentf/afw";
import { Card, PageHeader, Stack, Text } from "@opentf/afw-ui";

export const metadata = { title: "Dashboard" };

export default function Dashboard() {
  const visits = $derived((router.data as { visits?: number } | undefined)?.visits ?? 0);
  return (
    <Stack gap="lg">
      <PageHeader title="Dashboard" />
      <Card>
        <Text>Rendered in your browser, {visits} visits. Browser-only code is safe here.</Text>
      </Card>
    </Stack>
  );
}
