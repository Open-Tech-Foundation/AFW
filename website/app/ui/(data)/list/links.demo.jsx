import { List, ListItem } from "@opentf/afw-ui";

export default function Links() {
  return (
    <List label="Guides" variant="outlined">
      <ListItem href="/ui/installation" title="Installation" description="Add the kit and its theme" meta="2 min" />
      <ListItem href="/ui/theming" title="Theming" description="Your colors, dark mode and density" meta="4 min" />
      <ListItem href="/ui/icons" title="Icons" description="Use any icon set" meta="1 min" />
    </List>
  );
}
