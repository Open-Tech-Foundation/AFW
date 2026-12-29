// A live example: the running component, and the code of the file it runs from (see
// demo-source.js). `align`: "center", "form" (one column of fields) or "stretch" (full width).
// `rtl`: the example is in Arabic, right to left.
import { RawHtml, copyWithFeedback } from "@opentf/afw";
import { Tab, TabList, TabPanel, Tabs } from "@opentf/afw-ui";

export default function Demo({ source, label = "Example", align = "center", rtl, children }) {
  const code = $ref();
  return (
    <div class="ui-demo">
      <Tabs defaultValue="preview">
        <div class="ui-demo-bar">
          <TabList aria-label={label}>
            <Tab value="preview">Preview</Tab>
            <Tab value="code">Code</Tab>
          </TabList>
          <button type="button" class="ui-demo-copy" onclick={(e) => { copyWithFeedback(e.currentTarget, code.textContent); }}>
            <span class="afw-copy-label">Copy</span>
          </button>
        </div>
        <TabPanel value="preview">
          <div class="ui-demo-stage" data-align={align} dir={rtl ? "rtl" : undefined} lang={rtl ? "ar" : undefined}>{children}</div>
        </TabPanel>
        <TabPanel value="code">
          <pre class="ui-demo-code" tabindex="0"><code ref={code}><RawHtml html={source} /></code></pre>
        </TabPanel>
      </Tabs>
    </div>
  );
}
