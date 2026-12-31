import { Card, Container, Grid, Stack, ToggleGroup, ToggleItem } from "@opentf/afw-ui";

const WIDTHS = { base: "24rem", sm: "42rem", md: "56rem" };

export default function Rtl() {
  let width = $state("md");
  return (
    <Stack>
      <ToggleGroup label="عرض الصفحة" value={width} onValueChange={(w) => { width = w; }}>
        <ToggleItem value="base">ضيق</ToggleItem>
        <ToggleItem value="sm">متوسط</ToggleItem>
        <ToggleItem value="md">واسع</ToggleItem>
      </ToggleGroup>
      {/* Stands in for your page at that width, drawn smaller so that it fits here. */}
      <div style={{ overflow: "auto" }}>
        <div style={{ inlineSize: WIDTHS[width], zoom: 0.62 }}>
          <Container size="full">
            <Grid columns={{ base: 1, sm: 2, md: 3 }} gap={{ base: "sm", md: "lg" }}>
              {["واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة"].map((name) => <Card key={name}>{name}</Card>)}
            </Grid>
          </Container>
        </div>
      </div>
    </Stack>
  );
}
