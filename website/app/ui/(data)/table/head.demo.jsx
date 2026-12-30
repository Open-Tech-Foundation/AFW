import { Stack, Table } from "@opentf/afw-ui";

const LOOKS = { subtle: "Subtle", accent: "Accent", dark: "Dark" };

export default function Head() {
  return (
    <Stack gap="lg">
      {Object.entries(LOOKS).map(([head, name]) => (
        <Table key={head} head={head} caption={name}>
          <thead><tr><th scope="col">Berth</th><th scope="col">Boat</th><th scope="col" data-align="end">Nights</th></tr></thead>
          <tbody>
            <tr><th scope="row">A4</th><td>Marlin</td><td data-align="end">2</td></tr>
            <tr><th scope="row">C2</th><td>Selkie</td><td data-align="end">5</td></tr>
          </tbody>
        </Table>
      ))}
    </Stack>
  );
}
