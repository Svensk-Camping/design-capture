# Design capture

A web tool that makes a Claude Design "Copy as HTML" export short enough to
give to Claude in a chat.

Open the tool: https://svensk-camping.github.io/design-capture/

## Use the tool

1. In Claude Design, select a screen or component and choose Copy as HTML.
2. Open the tool and press Cmd+V, or drop a saved .html file on it.
3. Click Copy outline and paste the outline in your chat with Claude.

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

The tool is one file, `index.html`, with no build step. GitHub Pages publishes
the `main` branch.
