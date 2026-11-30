---
title: "Online Text Diff Checker Guide"
description: "Compare two versions of text side by side or in unified view with line numbers and inline highlights."
category: "dev"
toolId: "diff-checker"
---
Comparing text changes is essential for code reviews, config audits, and document revisions. Lumea Diff Checker compares lines and inline words locally using an LCS algorithm.

### How to Use

1. **Enter texts**: Paste the original text on the left and the modified text on the right (or click **Sample** to load an example).
2. **Choose options**: Switch between **Side by Side** and **Unified** views, or enable **Ignore Whitespace** and **Ignore Case** when needed.
3. **Compare**: Click **Compare Now** to inspect line numbers, addition/removal counts, and inline word changes.
4. **Copy or adjust**: Copy the formatted unified diff with **Copy Diff**, or click **Edit Input** to tweak either version.

### Features

- Side-by-side and unified diff views with synchronized line numbers
- Inline token-level change highlights and summary counts (`+added`, `-removed`, `unchanged`)
- Live toggles for whitespace normalization and case-insensitive comparison
- Quick **Sample** and **Swap** controls for rapid comparison

### Privacy

Both texts stay in browser memory. Line and word diff computation runs locally with zero server uploads.
