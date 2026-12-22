import { router } from "@opentf/afw";
import Copying from "../Copying.jsx";
export default function OnceProp() { return <div><Copying page={Number(router.query.page ?? 1)} /></div>; }
