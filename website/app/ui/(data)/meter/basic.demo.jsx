import { Meter } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <>
      <Meter label="Photos" value={30} low={60} high={85} optimum={0} />
      <Meter label="Documents" value={72} low={60} high={85} optimum={0} />
      <Meter label="Backups" value={94} low={60} high={85} optimum={0} valueText="9.4 of 10 GB" />
    </>
  );
}
