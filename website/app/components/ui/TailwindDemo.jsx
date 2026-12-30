// The demo app of /ui/styling, in a frame: it is a page of its own, without the site's theme.
import { RawHtml } from "@opentf/afw";
import { Tab, TabList, TabPanel, Tabs } from "@opentf/afw-ui";
import { files } from "virtual:tailwind-demo";

const ADDRESS = "/harbour-desk.html"; // the target "tailwind-demo" of esdev.json

export default function TailwindDemo() {
  return (
    <div class="ui-demo">
      <Tabs defaultValue="preview">
        <div class="ui-demo-bar">
          <TabList aria-label="Demo app">
            <Tab value="preview">Preview</Tab>
            {files.map((f) => <Tab key={f.name} value={f.name}>{f.name}</Tab>)}
          </TabList>
          <a class="ui-demo-copy" href={ADDRESS} target="_blank">Full size</a>
        </div>
        <TabPanel value="preview"><iframe class="ui-demo-frame" src={ADDRESS} title="Harbour desk, the demo app" loading="lazy"></iframe></TabPanel>
        {files.map((f) => (
          <TabPanel key={f.name} value={f.name}><pre class="ui-demo-code" tabindex="0"><code><RawHtml html={f.html} /></code></pre></TabPanel>
        ))}
      </Tabs>
    </div>
  );
}
