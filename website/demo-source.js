// esdev plugin: a `*.demo.jsx` file also exports its own source, highlighted.
//
//   import Sizes, { source } from "./sizes.demo.jsx";
//   <Demo source={source}><Sizes /></Demo>
//
//   import { files } from "virtual:tailwind-demo";   the files of tailwind-demo/, highlighted
//
// The code a page shows is therefore the code it runs. It is used twice: by the browser
// build (esdev.json) and by the prerender (ssg.js).
import { highlightCode } from "@opentf/syntax-highlighter";
import { file } from "runtime:fs";

const TAILWIND_FILES = { "look.js": "js", "AppButton.jsx": "jsx", "Desk.jsx": "jsx", "tailwind-demo.css": "css" };

export function demoSourcePlugin({ root = "." } = {}) {
  return {
    name: "site-demo-source",
    resolve: { filter: { id: /^virtual:tailwind-demo$/ }, handler: (id) => ({ id }) },
    load: {
      filter: { id: /^virtual:tailwind-demo$/ },
      async handler() {
        const files = [];
        for (const [name, language] of Object.entries(TAILWIND_FILES)) {
          const code = (await file(`${root}/tailwind-demo/${name}`).text()).trimEnd();
          files.push({ name, html: (await highlightCode(code, { language })).html });
        }
        return { code: `export const files = ${JSON.stringify(files)};`, type: "js" };
      },
    },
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
