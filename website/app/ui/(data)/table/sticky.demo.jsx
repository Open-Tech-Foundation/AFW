import { Table } from "@opentf/afw-ui";

const DAYS = Array.from({ length: 20 }, (_, i) => ({ day: `Day ${i + 1}`, visits: 100 + i * 37 }));

export default function Sticky() {
  return (
    <Table caption="Visits" maxHeight={220}>
      <thead><tr><th scope="col">Day</th><th scope="col" data-align="end">Visits</th></tr></thead>
      <tbody>
        {DAYS.map((row) => <tr key={row.day}><th scope="row">{row.day}</th><td data-align="end">{row.visits}</td></tr>)}
      </tbody>
    </Table>
  );
}
