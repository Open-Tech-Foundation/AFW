// Avatar — a person or a team: their picture, or their initials without one.
//
//   <Avatar name="Ada Lovelace" src="/people/ada.jpg" />
//   <Avatar name="Ada Lovelace" decorative /> Ada Lovelace
//
// - One image to screen readers, named by `name`. `decorative` hides it, for one beside
//   the name in text, which would be read twice.
// - A picture that fails to load gives way to the initials.
// - `tone` colours the initials; `shape` is "circle" or "square" (a team, a product).

// The first letter of the first and last words. A whole character, not half an emoji.
const initials = (name) => {
  const words = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  const pick = words.length > 1 ? [words[0], words.at(-1)] : words;
  return pick.map((w) => [...w][0].toLocaleUpperCase()).join("");
};

export function Avatar({ name, src, size = "md", shape = "circle", tone = "neutral", decorative = false, ...rest }) {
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
      {picture ? <img ref={img} class="afw-ui-avatar-image" src={picture} alt="" onerror={() => (failed = src)} /> : <span class="afw-ui-avatar-initials">{initials(name)}</span>}
    </span>
  );
}
