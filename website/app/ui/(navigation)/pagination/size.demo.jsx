import { Pagination } from "@opentf/afw-ui";

export default function Size() {
  let page = $state(3);
  let size = $state(10);
  return (
    <Pagination
      page={page}
      pageCount={Math.ceil(240 / size)}
      onPageChange={(p) => { page = p; }}
      pageSize={size}
      onPageSizeChange={(nextSize, nextPage) => { size = nextSize; page = nextPage; }}
    />
  );
}
