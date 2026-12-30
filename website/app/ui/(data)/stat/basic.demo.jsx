import { Card, Grid, Stat } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Grid min="11rem">
      <Card><Stat label="Revenue" value="$48,200" change="12%" trend="up" description="than last month" /></Card>
      <Card><Stat label="New customers" value="318" change="4%" trend="down" description="than last month" /></Card>
      <Card><Stat label="Refunds" value="31" change="6" trend="down" tone="success" description="than last month" /></Card>
    </Grid>
  );
}
