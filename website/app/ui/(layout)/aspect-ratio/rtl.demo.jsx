import { AspectRatio, Grid, Stack, Text } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Grid min="10rem">
      <Stack gap="xs">
        <AspectRatio><img src="/img/demo-lake.svg" alt="بحيرة جبلية عند الشروق" /></AspectRatio>
        <Text size="sm" tone="muted">بحيرة جبلية</Text>
      </Stack>
      <Stack gap="xs">
        <AspectRatio><img src="/img/demo-dunes.svg" alt="كثبان رملية تحت سماء صافية" /></AspectRatio>
        <Text size="sm" tone="muted">كثبان رملية</Text>
      </Stack>
    </Grid>
  );
}
