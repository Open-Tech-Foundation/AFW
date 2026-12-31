import { Field, Select } from "@opentf/afw-ui";

// Drawn, not emoji: Windows has no color flags among its emoji.
// `across` and `down` are stripes. `marks` are the shapes on top of them.
const Flag = ({ across, down, marks = [] }) => {
  const colors = across ?? down;
  const size = (across ? 14 : 21) / colors.length;
  return (
    <svg viewBox="0 0 21 14" style={{ inlineSize: "21px", blockSize: "14px", borderRadius: "2px", boxShadow: "0 0 0 1px rgb(0 0 0 / 0.15)" }} aria-hidden="true">
      {colors.map((c, i) => across ? <rect y={i * size} width="21" height={size} fill={c} /> : <rect x={i * size} width={size} height="14" fill={c} />)}
      {marks.map(([color, d]) => <path fill={color} d={d} />)}
    </svg>
  );
};

const STARS = "M11.6 4.9l.47 1.45h1.53l-1.24.9.47 1.45-1.23-.9-1.23.9.47-1.45-1.24-.9h1.53zM17 4.9l.47 1.45H19l-1.24.9.47 1.45-1.23-.9-1.23.9.47-1.45-1.24-.9h1.53z";
const SAO_TOME = [["#ffce00", "M0 4h21v6H0z"], ["#d21034", "M0 0l7 7-7 7z"], ["#000", STARS]];

const COUNTRIES = [
  { value: "FR", label: "France", icon: () => <Flag down={["#002654", "#fff", "#ce1126"]} /> },
  { value: "DE", label: "Germany", icon: () => <Flag across={["#000", "#d00", "#ffce00"]} /> },
  { value: "IN", label: "India", icon: () => <Flag across={["#f93", "#fff", "#128807"]} marks={[["#008", "M10.5 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 .6a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z"]]} /> },
  { value: "ID", label: "Indonesia", icon: () => <Flag across={["#ce1126", "#fff"]} /> },
  { value: "IE", label: "Ireland", icon: () => <Flag down={["#169b62", "#fff", "#ff883e"]} /> },
  { value: "IT", label: "Italy", icon: () => <Flag down={["#009246", "#fff", "#ce2b37"]} /> },
  { value: "JP", label: "Japan", icon: () => <Flag across={["#fff"]} marks={[["#bc002d", "M10.5 2.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4z"]]} /> },
  { value: "NG", label: "Nigeria", icon: () => <Flag down={["#008751", "#fff", "#008751"]} /> },
  { value: "ST", label: "São Tomé and Príncipe", icon: () => <Flag across={["#12ad2b"]} marks={SAO_TOME} /> },
  { value: "SL", label: "Sierra Leone", icon: () => <Flag across={["#1eb53a", "#fff", "#0072c6"]} /> },
  { value: "SE", label: "Sweden", icon: () => <Flag across={["#006aa7"]} marks={[["#fecc00", "M6 0h3v14H6zM0 5.5h21v3H0z"]]} /> },
  { value: "UA", label: "Ukraine", icon: () => <Flag across={["#0057b7", "#ffd700"]} /> },
];

export default function Country() {
  let country = $state("ST");
  return (
    <Field label="Country" description={`Value: ${country}`}>
      <Select autocomplete="country" options={COUNTRIES} value={country} onValueChange={(v) => { country = v; }} />
    </Field>
  );
}
