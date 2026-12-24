import { Card, Grid } from "@opentf/afw-ui";

export default function GridExample() {
  return (
    <Grid min="9rem">
      {["Requests", "Errors", "Users", "Storage", "Regions"].map((name) => <Card key={name}>{name}</Card>)}
    </Grid>
  );
}
