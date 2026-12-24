import { Alert, Stack } from "@opentf/afw-ui";

export default function Tones() {
  return (
    <Stack>
      <Alert tone="info">Maintenance is planned for Sunday.</Alert>
      <Alert tone="success" title="Domain verified">Your site is live.</Alert>
      <Alert tone="warning" variant="outline" title="Storage is almost full" role="note">You have used 9.2 GB of 10 GB.</Alert>
      <Alert tone="accent" variant="filled">A new version is ready.</Alert>
    </Stack>
  );
}
