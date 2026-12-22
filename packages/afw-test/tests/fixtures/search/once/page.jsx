export default function Once({ query }) { const page = Number(query.page ?? 1); return <p id="out">{page}</p>; }
