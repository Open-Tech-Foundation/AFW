import { DescriptionList } from "@opentf/afw-ui";

export default function Columns() {
  return (
    <DescriptionList columns={{ base: 1, sm: 3 }}>
      <div><dt>Plan</dt><dd>Team</dd></div>
      <div><dt>Seats</dt><dd>12 of 20</dd></div>
      <div><dt>Renews</dt><dd>1 March 2027</dd></div>
    </DescriptionList>
  );
}
