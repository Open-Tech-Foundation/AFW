// Packages section layout. Each package has its own sidebar: its pages, its API reference and
// a way back to the list. The marketing navbar/footer come from the root layout, so this
// renders with `frame={false}`.

import { DocsLayout } from "@opentf/afw-docs";
import navMap from "@opentf/afw-docs/nav";
import config from "../../afw.config.js";

const [overview, ...packages] = navMap["/packages"];

// `{ [base path]: sidebar }`: the longest base that matches the page wins.
const nav = {
  "/packages": [overview, ...packages.map(({ title, items }) => ({ title, path: items[0].path }))],
};
for (const pkg of packages) {
  nav[pkg.items[0].path] = [{ title: "All packages", path: overview.path }, pkg];
}

export default function PackagesLayoutRoute(props) {
  return (
    <DocsLayout config={config.docs} siteUrl={config.site?.url} frame={false} nav={nav}>
      {props.children}
    </DocsLayout>
  );
}
