import { Pending, resource } from "@opentf/afw";

const Heavy = () => import("./Card.jsx");

function Data({ load }) {
  const data = resource(load);
  return <p>{data.data ?? "none"}</p>;
}

export default function Waiting({ load }) {
  return (
    <div>
      <Pending fallback={<span>loading</span>}>
        <Data load={load} />
      </Pending>
      <Heavy title="lazy">inside</Heavy>
    </div>
  );
}
