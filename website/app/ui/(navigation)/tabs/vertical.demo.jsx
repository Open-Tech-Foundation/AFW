import { Tab, TabList, TabPanel, Tabs } from "@opentf/afw-ui";

export default function Vertical() {
  return (
    <Tabs defaultValue="general" orientation="vertical">
      <TabList aria-label="Settings">
        <Tab value="general">General</Tab>
        <Tab value="people" count={3}>People and access</Tab>
        <Tab value="billing">Billing</Tab>
      </TabList>
      <TabPanel value="general"><p>The name of the project and its address.</p></TabPanel>
      <TabPanel value="people"><p>Three people can edit.</p></TabPanel>
      <TabPanel value="billing"><p>The next invoice is on the 1st.</p></TabPanel>
    </Tabs>
  );
}
