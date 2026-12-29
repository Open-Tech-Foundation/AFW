import { Button, Card, Grid, Inline, Stack } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Stack>
      <Inline gap="sm"><Button>واحد</Button><Button>اثنان</Button><Button>ثلاثة</Button></Inline>
      <Grid columns={2} gap="sm"><Card>أربعة</Card><Card>خمسة</Card><Card>ستة</Card></Grid>
    </Stack>
  );
}
