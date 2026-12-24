// Generic tabbed panel. `tabs` is an array of `{ label, content }`. `content` is
// rendered as-is: a string is plain text, a node is the node. For a code panel with a
// copy button, pass a `CodeBlock`: `{ label, content: <CodeBlock code="…" /> }`.
//
//   <Tabs label="Package manager" tabs={[{ label: "npm", content: <CodeBlock code="npm i …" /> }, …]} />
//
// Behavior is `@opentf/afw-ui`'s Tabs, the WAI-ARIA tabs pattern: one tab stop for the
// list; Arrow Left/Right (wrapping), Home and End move focus and select the tab. A hidden
// panel is `hidden="until-found"`, so find-in-page (and the search index) can reach its text.

import { Tab, TabList, TabPanel, Tabs as TabSet } from "@opentf/afw-ui";

export default function Tabs(props) {
  const tabs = $derived(props.tabs || []);
  return (
    <div class="afwd-tabs">
      <TabSet defaultValue="0">
        <TabList class="afwd-tabs-list" aria-label={props.label}>
          {tabs.map((tab, i) => (
            <Tab value={String(i)} class="afwd-tab">{tab.label}</Tab>
          ))}
        </TabList>
        <div class="afwd-tabs-panels">
          {tabs.map((tab, i) => (
            <TabPanel value={String(i)} class="afwd-tab-panel">{tab.content}</TabPanel>
          ))}
        </div>
      </TabSet>
    </div>
  );
}
