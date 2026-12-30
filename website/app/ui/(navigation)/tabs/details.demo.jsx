import { Tab, TabList, TabPanel, Tabs } from "@opentf/afw-ui";

const Icon = ({ d }) => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Details() {
  return (
    <Tabs defaultValue="inbox">
      <TabList aria-label="Mail">
        <Tab value="inbox" icon={<Icon d="M2 9l2-6h8l2 6v4H2V9h3.5l1 2h3l1-2H14" />} count={12}>Inbox</Tab>
        <Tab value="drafts" icon={<Icon d="m3 13 1-3 7-7 2 2-7 7-3 1Z" />} count={2}>Drafts</Tab>
        <Tab value="sent" icon={<Icon d="M14 2 2 7l5 2 2 5 5-12Z" />}>Sent</Tab>
      </TabList>
      <TabPanel value="inbox"><p>12 new messages.</p></TabPanel>
      <TabPanel value="drafts"><p>2 drafts.</p></TabPanel>
      <TabPanel value="sent"><p>Nothing sent today.</p></TabPanel>
    </Tabs>
  );
}
