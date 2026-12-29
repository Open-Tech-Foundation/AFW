import { Card, Container, Grid } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <Container size="full">
      <Grid columns={{ base: 1, sm: 2, md: 3 }} gap={{ base: "sm", md: "lg" }}>
        {["واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة"].map((name) => <Card key={name}>{name}</Card>)}
      </Grid>
    </Container>
  );
}
