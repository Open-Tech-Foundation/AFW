import { AspectRatio, Grid, Stack, Text } from "@opentf/afw-ui";

export default function Fit() {
  return (
    <Grid min="12rem">
      <Stack gap="xs">
        <AspectRatio ratio={1} fit="cover"><img src="/img/demo-city.svg" alt="A city at night, its sides cut off" /></AspectRatio>
        <Text size="sm" tone="muted">cover: fills the box</Text>
      </Stack>
      <Stack gap="xs">
        <AspectRatio ratio={1} fit="contain"><img src="/img/demo-city.svg" alt="All of the city at night" /></AspectRatio>
        <Text size="sm" tone="muted">contain: shows all of it</Text>
      </Stack>
    </Grid>
  );
}
