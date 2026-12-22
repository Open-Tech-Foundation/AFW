import { router } from "@opentf/afw";
import Path from "../Path.jsx";
export default function Page({ params }) {
  onMount(() => { globalThis.__log?.push("page mount"); return () => globalThis.__log?.push("page cleanup"); });
  return <p id="page">{router.pathname} {params.id} {params.post}<Path /></p>;
}
