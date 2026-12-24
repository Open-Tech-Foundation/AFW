// UI kit section: its own sidebar, from the folders under app/ui. A folder in brackets is a
// sidebar group and not part of the address: `(actions)/button` is /ui/button.
import { DocsLayout } from "@opentf/afw-docs";
import config from "../../afw.config.js";

export default function UiLayoutRoute(props) {
  return (
    <DocsLayout config={config.docs} siteUrl={config.site?.url} frame={false}>
      {props.children}
    </DocsLayout>
  );
}
