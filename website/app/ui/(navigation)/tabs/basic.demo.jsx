import { Tab, TabList, TabPanel, Tabs } from "@opentf/afw-ui";

export default function Basic() {
  return (
    <Tabs defaultValue="overview">
      <TabList aria-label="Project">
        <Tab value="overview">Overview</Tab>
        <Tab value="activity">Activity</Tab>
        <Tab value="billing" disabled>Billing</Tab>
      </TabList>
      <TabPanel value="overview"><p>12 changes this week.</p></TabPanel>
      <TabPanel value="activity"><p>Ada renamed the project.</p></TabPanel>
      <TabPanel value="billing"><p>Next invoice on the 1st.</p></TabPanel>
    </Tabs>
  );
}
