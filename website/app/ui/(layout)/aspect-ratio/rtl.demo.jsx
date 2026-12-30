import { AspectRatio, Grid, Surface } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Grid min="9rem">
      <AspectRatio><Surface level="sunken">شاشة عريضة</Surface></AspectRatio>
      <AspectRatio ratio={1}><Surface level="sunken">مربع</Surface></AspectRatio>
    </Grid>
  );
}
