import { router } from "@opentf/afw";
import Copying from "../Copying.jsx";
export default function Rows() { return <ul>{(router.data?.rows ?? []).map((n) => <li key="one"><Copying page={n} /></li>)}</ul>; }
