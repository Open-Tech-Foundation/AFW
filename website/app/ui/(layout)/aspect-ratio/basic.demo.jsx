import { AspectRatio, Grid, Surface } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Grid min="9rem">
      <AspectRatio><Surface level="sunken">16 / 9</Surface></AspectRatio>
      <AspectRatio ratio="4 / 3"><Surface level="sunken">4 / 3</Surface></AspectRatio>
      <AspectRatio ratio={1}><Surface level="sunken">1</Surface></AspectRatio>
    </Grid>
  );
}
