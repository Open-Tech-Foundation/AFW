// List — rows with an icon or a picture, a title, a second line and what can be done: settings,
// members, an inbox.
//
//   <List label="Members">
//     <ListItem icon={<Avatar name="Ada Lovelace" />} title="Ada Lovelace" description="ada@example.com" meta="Owner"
//       href="/people/ada" actions={<IconButton label="Remove Ada"><TrashIcon /></IconButton>} />
//   </List>
//
// With `href` the title is a link, with `onSelect` a button, and a press anywhere on the row
// reaches it. `actions` stay on their own. For a list to choose from use Listbox, for columns
// Table, for thousands of rows VirtualList.

import { localizePath } from "@opentf/afw";
import { navigateOnClick } from "../internal/navigate.js";

// Roles rather than <ul>/<li>: each item is a component with a host element of its own.
export function List({ label, variant = "lines", children, ...rest }) {
  return (
    <div {...rest} role="list" class={["afw-ui-list", rest.class]} aria-label={label ?? rest["aria-label"]} data-variant={variant}>
      {children}
    </div>
  );
}

export function ListItem({ title, description, icon, meta, actions, href, onSelect, children, classes, ...rest }) {
  return (
    <div {...rest} role="listitem" class={["afw-ui-list-item", rest.class]} data-pressable={href || onSelect ? "" : undefined}>
      {icon ? <span class={["afw-ui-list-icon", classes?.icon]} aria-hidden="true">{icon}</span> : null}
      <div class={["afw-ui-list-body", classes?.body]}>
        {href ? (
          <a href={localizePath(href)} class={["afw-ui-list-title", classes?.title]} onclick={navigateOnClick}>{title}</a>
        ) : onSelect ? (
          <button type="button" class={["afw-ui-list-title", classes?.title]} onclick={(e) => onSelect(e)}>{title}</button>
        ) : (
          <span class={["afw-ui-list-title", classes?.title]}>{title}</span>
        )}
        {description ? <span class={["afw-ui-list-description", classes?.description]}>{description}</span> : null}
        {children}
      </div>
      {meta != null ? <span class={["afw-ui-list-meta", classes?.meta]}>{meta}</span> : null}
      {actions ? <div class={["afw-ui-list-actions", classes?.actions]}>{actions}</div> : null}
    </div>
  );
}
