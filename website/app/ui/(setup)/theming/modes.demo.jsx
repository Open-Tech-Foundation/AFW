import { Button, Card } from "@opentf/afw-ui";

export default function Modes() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(12rem, 1fr))", gap: "1rem" }}>
      {["light", "dark"].map((mode) => (
        <div key={mode} data-theme={mode} style={{ color: "var(--afw-ui-ink)" }}>
          <Card>
            <h3>{mode === "light" ? "Light" : "Dark"}</h3>
            <p>Forced with data-theme.</p>
            <footer><Button variant="filled" size="sm">Open</Button></footer>
          </Card>
        </div>
      ))}
    </div>
  );
}
