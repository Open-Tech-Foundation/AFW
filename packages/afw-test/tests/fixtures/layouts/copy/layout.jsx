import { router } from "@opentf/afw";
export default function Copy({ children }) { const path = router.pathname; return <div id="copy"><i>{path}</i>{children}</div>; }
