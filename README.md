# Design capture

A web tool that makes a Claude Design "Copy as HTML" export short enough to
give to Claude in a chat.

Open the tool: https://svensk-camping.github.io/design-capture/

## Use the tool

1. In Claude Design, select a screen or component and choose Copy as HTML.
2. Open the tool and press Cmd+V, or drop a saved .html file on it.
3. Click Copy outline and paste the outline in your chat with Claude.

## Use the browser extension

The extension adds **Layout** to the right-click menu **Copy as** in Claude
Design, so you do not need the page. Download it, with install steps, from
https://svensk-camping.github.io/design-capture/#extension

Short menus show **Copy as layout** below **Copy as HTML**. The outline names
each design-system component and its settings, for example
`component: BenefitCard icon=tag tone=highlight`. Background, direction,
alignment and similar styles are left out inside a component, because its
definition has them. A pasted HTML export has no component names, so the page
keeps these styles everywhere.

The extension finds the menu by its SVG and HTML rows. If Claude Design changes
that menu, the Layout row can disappear.

## What the outline contains

- One line for each element, indented by depth, with its text.
- Layout, spacing, size, type, colour, border, radius and shadow values.
  Colours show as hex.
- The design token names that have the same value, in brackets. The tool reads
  the token names from the export, so it works with every design system.

The outline does not contain default values, icon paths, images, unstyled
wrappers, hidden layers, or inherited values that do not change. The export has no hover or
pressed states.

All processing occurs in the browser. The tool does not send or store the
pasted HTML.

## Change the tool

The page is one file, `index.html`. GitHub Pages publishes the `main` branch.

The extension is in `extension/`. Its `converter.js` is generated from
`index.html`. After a change to the converter or the extension, raise `version`
in `extension/manifest.json` and run `node build.mjs`. This also makes the
download, `downloads/copy-as-layout.zip`.
