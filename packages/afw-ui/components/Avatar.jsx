// Avatar — a person or a team: their picture, or their initials without one.
//
//   <Avatar name="Ada Lovelace" src="/people/ada.jpg" />
//   <Avatar name="Ada Lovelace" decorative /> Ada Lovelace
//
// - One image to screen readers, named by `name`. `decorative` hides it, for one beside
//   the name in text, which would be read twice.
// - A picture that fails to load gives way to the initials.
// - `status` ("online", "away", "busy", "offline") puts a mark on it, which its name says too.
//   `badge` puts anything there: a flag, a check, or a count, which is made a `Badge`.
// - `tone` colours the initials; `shape` is "circle" or "square" (a team, a product).

// AvatarGroup — a few people together, overlapping, and how many more there are.
//
//   <AvatarGroup label="Reviewers" max={3} items={[{ name: "Ada Lovelace", src }, …]} />
//
// `total` is the count when `items` holds only the first of them.

import { uiText } from "../internal/texts.js";
import { Badge } from "./Status.jsx";

const STATUS = { online: "statusOnline", away: "statusAway", busy: "statusBusy", offline: "statusOffline" };

// The first letter of the first and last words. A whole character, not half an emoji.
const initials = (name) => {
  const words = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  const pick = words.length > 1 ? [words[0], words.at(-1)] : words;
  return pick.map((w) => [...w][0].toLocaleUpperCase()).join("");
};

export function Avatar({ name, src, size = "md", shape = "circle", tone = "neutral", decorative = false, status, badge, classes, ...rest }) {
  const says = $derived(STATUS[status] ? uiText(STATUS[status]) : null);
  // A count, told by its text: on the server an element is text too.
  const plain = $derived(/^\d+\+?$/.test(String(badge)));
  return status || badge ? (
    <span class={["afw-ui-avatar-frame", classes?.frame]} data-size={size} data-shape={shape}>
      <Face {...rest} classes={classes} name={says ? `${name}, ${says}` : name} initials={initials(name)} src={src} size={size} shape={shape} tone={tone} decorative={decorative} />
      {status ? <span class={["afw-ui-avatar-status", classes?.status]} data-status={status} aria-hidden="true"></span> : null}
      {plain ? <span class={["afw-ui-avatar-badge", classes?.badge]} aria-hidden={decorative ? "true" : undefined}><Badge size="sm" tone="danger" variant="filled">{badge}</Badge></span> : null}
      {badge && !plain ? <span class={["afw-ui-avatar-badge", classes?.badge]} aria-hidden={decorative ? "true" : undefined}>{badge}</span> : null}
    </span>
  ) : (
    <Face {...rest} classes={classes} name={name} initials={initials(name)} src={src} size={size} shape={shape} tone={tone} decorative={decorative} />
  );
}

export function AvatarGroup({ items = [], max = 4, total, label, size = "md", shape = "circle", classes, ...rest }) {
  const count = $derived(Math.max(total ?? 0, items.length));
  // One more is shown as itself: "+1" would take the same room.
  const shown = $derived(count <= max + 1 ? items.slice(0, max + 1) : items.slice(0, max));
  const more = $derived(count - shown.length);
  return (
    <ul {...rest} role="list" class={["afw-ui-avatar-group", rest.class]} aria-label={label} data-size={size}>
      {shown.map((person, i) => (
        <li key={person.id ?? i}>
          <Avatar class={classes?.avatar} classes={classes} name={person.name} src={person.src} tone={person.tone ?? "neutral"} status={person.status} size={size} shape={shape} />
        </li>
      ))}
      {more > 0 ? (
        <li>
          <span class={["afw-ui-avatar", classes?.more]} data-more="" role="img" aria-label={uiText("morePeople", { count: more })} data-size={size} data-shape={shape} data-tone="neutral">{`+${more}`}</span>
        </li>
      ) : null}
    </ul>
  );
}

function Face({ name, initials, src, size, shape, tone, decorative, classes, ...rest }) {
  const img = $ref();
  let failed = $state(null); // the address that failed, so a new `src` is tried again
  const picture = $derived(src && src !== failed ? src : null);
  // A picture in the server HTML can fail before this script listens for it.
  onMount(() => {
    if (img?.complete && img.naturalWidth === 0) failed = src;
  });
  return (
    <span
      {...rest}
      class={["afw-ui-avatar", rest.class]}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative ? "true" : undefined}
      data-size={size}
      data-shape={shape}
      data-tone={tone}
    >
      {picture ? <img ref={img} class={["afw-ui-avatar-image", classes?.image]} src={picture} alt="" onerror={() => (failed = src)} /> : <span class={["afw-ui-avatar-initials", classes?.initials]}>{initials}</span>}
    </span>
  );
}
