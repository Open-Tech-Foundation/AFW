import { Tab, TabList, TabPanel, Tabs } from "@opentf/afw-ui";

export default function Segmented() {
  let range = $state("week");
  return (
    <Tabs variant="segmented" value={range} onValueChange={(v) => { range = v; }}>
      <TabList aria-label="Time range">
        <Tab value="day">Day</Tab>
        <Tab value="week">Week</Tab>
        <Tab value="month">Month</Tab>
      </TabList>
      <TabPanel value="day"><p>182 requests.</p></TabPanel>
      <TabPanel value="week"><p>1,204 requests.</p></TabPanel>
      <TabPanel value="month"><p>5,310 requests.</p></TabPanel>
    </Tabs>
  );
}
