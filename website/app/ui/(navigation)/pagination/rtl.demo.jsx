import { Pagination } from "@opentf/afw-ui";

export default function Rtl() {
  let page = $state(4);
  return (
    <Pagination
      page={page}
      pageCount={12}
      onPageChange={(p) => { page = p; }}
      label="الصفحات"
      previousLabel="السابق"
      nextLabel="التالي"
      pageLabel={(p) => `الصفحة ${p}`}
    />
  );
}
