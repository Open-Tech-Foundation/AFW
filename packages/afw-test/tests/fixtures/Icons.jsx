import Toggle from "../fixtures/Toggle.jsx";
import Star from "./Star.jsx";
export default function Icons({ items, kind }) {
  const Fixed = Star;
  return <div><Fixed />{items.map((item) => { const Icon = item.icon; return <p key={item.id}><Icon /></p>; })}</div>;
}
