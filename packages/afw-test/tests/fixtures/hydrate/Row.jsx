import { Theme } from "./theme.js";

export default function Row({ item, onPick, format }) {
  const id = $id();
  const theme = $context(Theme);
  return (
    <li>
      <label for={id}>{format(item.name)}</label>
      <input id={id} value={item.name} />
      <button onclick={() => onPick(item)}>pick {item.name}</button>
      {theme === "dark" ? <i>dark row</i> : <b>light row</b>}
    </li>
  );
}
