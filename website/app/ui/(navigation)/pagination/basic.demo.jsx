import { Pagination } from "@opentf/afw-ui";

export default function Basic() {
  let page = $state(4);
  return <Pagination page={page} pageCount={12} onPageChange={(p) => { page = p; }} />;
}
