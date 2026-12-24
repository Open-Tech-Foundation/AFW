import { Card, Grid } from "@opentf/afw-ui";

export default function Variants() {
  return (
    <Grid min="10rem">
      {["outline", "raised", "filled", "plain"].map((variant) => (
        <Card key={variant} variant={variant}><h3>{variant}</h3><p>4,210 requests.</p></Card>
      ))}
    </Grid>
  );
}
