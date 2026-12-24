import { Stack, Table } from "@opentf/afw-ui";

export default function Variants() {
  return (
    <Stack gap="lg">
      {["line", "striped", "grid"].map((variant) => (
        <Table key={variant} caption={`Plans, ${variant}`} variant={variant}>
          <thead><tr><th scope="col">Plan</th><th scope="col">Seats</th><th scope="col" data-align="end">Price</th></tr></thead>
          <tbody>
            <tr><th scope="row">Solo</th><td>1</td><td data-align="end">$9</td></tr>
            <tr><th scope="row">Team</th><td>10</td><td data-align="end">$29</td></tr>
            <tr><th scope="row">Company</th><td>50</td><td data-align="end">$99</td></tr>
          </tbody>
        </Table>
      ))}
    </Stack>
  );
}
