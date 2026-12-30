import { Grid, Surface } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Grid min="9rem">
      <Surface level="raised">سطح مرتفع</Surface>
      <Surface level="sunken">سطح منخفض</Surface>
      <Surface level="accent">سطح مميز</Surface>
    </Grid>
  );
}
