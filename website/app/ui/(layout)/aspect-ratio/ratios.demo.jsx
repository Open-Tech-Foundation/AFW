import { AspectRatio, Grid, Stack, Text } from "@opentf/afw-ui";

const PICTURES = [
  { ratio: "16 / 9", use: "Video", src: "/img/demo-lake.svg", alt: "A mountain lake at sunrise" },
  { ratio: "4 / 3", use: "Photo", src: "/img/demo-city.svg", alt: "A city by the river at night" },
  { ratio: 1, use: "Thumbnail", src: "/img/demo-dunes.svg", alt: "Sand dunes under a clear sky" },
];

export default function Ratios() {
  return (
    <Grid min="10rem">
      {PICTURES.map((p) => (
        <Stack key={p.use} gap="xs">
          <AspectRatio ratio={p.ratio}><img src={p.src} alt={p.alt} /></AspectRatio>
          <Text size="sm" tone="muted">{p.use}: {p.ratio}</Text>
        </Stack>
      ))}
    </Grid>
  );
}
