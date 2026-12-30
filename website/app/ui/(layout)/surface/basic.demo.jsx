import { Grid, Surface } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Grid min="9rem">
      <Surface border>Base</Surface>
      <Surface level="raised">Raised</Surface>
      <Surface level="sunken">Sunken</Surface>
      <Surface level="accent">Accent</Surface>
    </Grid>
  );
}
