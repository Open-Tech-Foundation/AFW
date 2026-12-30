import { badge, cell } from "./helpers-only.jsx";
import Dot from "./HelperDot.jsx";

const person = (name, color) => ({ name, icon: () => <Dot color={color} /> });
const row = (p) => <li>{p.icon()}<span>{p.name}</span></li>;
const PEOPLE = [person("Ada", "red"), person("Bob", "blue")];

export default function Helpers() {
  let count = $state(3);
  return (
    <section>
      <p class="own">{PEOPLE[0].icon()} {PEOPLE[1].name}</p>
      <ul>{row(PEOPLE[0])}</ul>
      <p class="badge">{badge("green")()}</p>
      <p class="cell">{cell(count)}</p>
      <button onclick={() => (count = 12)}>more</button>
    </section>
  );
}
