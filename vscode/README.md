# KaTikZ

Open a Markdown file and run **Markdown: Open Preview to the Side**. Use `$$...$$` or `\[...\]` for display diagrams. Bare `tikzcd` and `tikzpicture` environments and fenced blocks also work. Use `$...$` or `\(...\)` for inline math and small diagrams.

```markdown
A blue arrow $\tikz{\draw[blue,->] (0,0) -- (0.5,0);}$ represents a map $f:X\to Y$.
```

The extension implements a subset of TikZ in JavaScript and uses KaTeX for math.

Define a KaTeX macro with `$\gdef\RR{\mathbb{R}}$` and use `$\RR$` in later formulas or `\RR` in diagram labels.
