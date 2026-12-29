import { Tab, TabList, TabPanel, Tabs } from "../../components/Tabs.jsx";

export function Basic(props) {
  return (
    <Tabs defaultValue="b" activation={props.activation} onValueChange={props.onChange}>
      <TabList aria-label="Project">
        <Tab value="a">Overview</Tab>
        <Tab value="b">Activity</Tab>
        <Tab value="c" disabled>Archived</Tab>
        <Tab value="d">Settings</Tab>
      </TabList>
      <TabPanel value="a">Overview panel</TabPanel>
      <TabPanel value="b">Activity panel</TabPanel>
      <TabPanel value="c">Archived panel</TabPanel>
      <TabPanel value="d">Settings panel</TabPanel>
    </Tabs>
  );
}

export function Column(props) {
  return (
    <Tabs defaultValue="a" orientation="vertical" onValueChange={props.onChange}>
      <TabList aria-label="Settings">
        <Tab value="a" icon={<i class="dot" />} count={0}>General</Tab>
        <Tab value="b">People</Tab>
      </TabList>
      <TabPanel value="a">General panel</TabPanel>
      <TabPanel value="b">People panel</TabPanel>
    </Tabs>
  );
}
