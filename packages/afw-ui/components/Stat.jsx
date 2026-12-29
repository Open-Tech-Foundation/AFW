// Stat — a number, what it is, and how it changed: the top of a dashboard.
//
//   <Grid columns={{ base: 1, sm: 3 }}>
//     <Card><Stat label="Revenue" value="$48,200" change="12%" trend="up" description="than last month" /></Card>
//     <Card><Stat label="Refunds" value="31" change="4" trend="down" tone="success" /></Card>
//   </Grid>
//
// Format the numbers yourself, for the reader's language. `trend` draws an arrow and says "Up" or
// "Down" to a screen reader. Up is green and down is red; `tone` changes that where less is better.

import { uiText } from "../internal/texts.js";
import { VisuallyHidden } from "./Button.jsx";

const TONES = { up: "success", down: "danger", flat: "neutral" };
const ARROWS = { up: "M8 13V3.5M4 7l4-4 4 4", down: "M8 3v9.5M4 9l4 4 4-4", flat: "M3 8h10" };

export function Stat({ label, value, icon, change, trend, tone, description, size = "md", classes, ...rest }) {
  const name = $derived(trend === "up" ? uiText("trendUp") : trend === "down" ? uiText("trendDown") : trend === "flat" ? uiText("trendFlat") : "");
  return (
    <dl {...rest} class={["afw-ui-stat", rest.class]} data-size={size} data-tone={tone ?? TONES[trend] ?? "neutral"}>
      <dt class={["afw-ui-stat-label", classes?.label]}>
        {icon ? <span class={["afw-ui-stat-icon", classes?.icon]} aria-hidden="true">{icon}</span> : null}
        {label}
      </dt>
      <dd class={["afw-ui-stat-value", classes?.value]}>{value}</dd>
      {change != null || trend || description ? (
        <dd class={["afw-ui-stat-foot", classes?.foot]}>
          {change != null || trend ? (
            <span class={["afw-ui-stat-change", classes?.change]}>
              {ARROWS[trend] ? (
                <svg class={["afw-ui-stat-arrow", classes?.arrow]} viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d={ARROWS[trend]} />
                </svg>
              ) : null}
              {name ? <VisuallyHidden>{name}{" "}</VisuallyHidden> : null}
              {change}
            </span>
          ) : null}
          {description ? <span class={["afw-ui-stat-description", classes?.description]}>{" "}{description}</span> : null}
        </dd>
      ) : null}
    </dl>
  );
}
