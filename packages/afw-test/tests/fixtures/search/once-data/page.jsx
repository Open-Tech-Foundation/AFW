import { router } from "@opentf/afw";
export default function OnceData() { const { rows } = router.data; return <p id="out">{rows.join()}</p>; }
