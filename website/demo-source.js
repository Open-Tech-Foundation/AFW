// esdev plugin: a `*.demo.jsx` file also exports its own source, highlighted.
//
//   import Sizes, { source } from "./sizes.demo.jsx";
//   <Demo source={source}><Sizes /></Demo>
//
// The code a page shows is therefore the code it runs. It is used twice: by the browser
// build (esdev.json) and by the prerender (ssg.js).
import { highlightCode } from "@opentf/syntax-highlighter";

export function demoSourcePlugin() {
  return {
    name: "site-demo-source",
    transform: {
      order: "pre", // before the AFW compiler, while it is still the author's JSX
      filter: { id: /\.demo\.jsx$/ },
      async handler(code) {
        const { html } = await highlightCode(code.trimEnd(), { language: "jsx" });
        return { code: `${code}\nexport const source = ${JSON.stringify(html)};\n`, type: "jsx" };
      },
    },
  };
}
