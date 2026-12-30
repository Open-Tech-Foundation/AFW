import { Tab, TabList, TabPanel, Tabs } from "@opentf/afw-ui";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function Many() {
  return (
    <Tabs defaultValue="August">
      <TabList aria-label="Months">{MONTHS.map((m) => <Tab key={m} value={m}>{m}</Tab>)}</TabList>
      {MONTHS.map((m) => <TabPanel key={m} value={m}><p>Arrivals in {m}.</p></TabPanel>)}
    </Tabs>
  );
}
