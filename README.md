# KaTikZ

KaTikZ builds on [KaTeX](https://katex.org/) to render math and TikZ diagrams on websites and in VS Code Markdown previews.

**KaTeX typesets every formula and diagram label.** KaTikZ parses a subset of `tikzcd` and `tikzpicture`, measures the labels to lay out diagrams, and draws paths and arrows in SVG.

**[HTML playground](https://pzhoumath.github.io/KaTikZ/)** · **[Markdown playground](https://pzhoumath.github.io/KaTikZ/md.html)**

Edit the source on the left and see the result on the right. In the Markdown playground, choose **Open .md** to preview a local file with math and diagrams.

## 1. Add KaTikZ to a website

**Add this one line to your HTML `<head>`.** It includes KaTeX, its stylesheet, and its fonts.

```html
<script defer src="https://pzhoumath.github.io/KaTikZ/dist/katikz.js"></script>
```

Use `$...$` or `\(...\)` for inline math and small diagrams, and `$$...$$` or `\[...\]` for displays. A KaTeX `\gdef` in ordinary math is available to later formulas and diagram labels on the same page.

```html
<p>$\gdef\RR{\mathbb{R}}$ A map from $\RR$ to itself</p>
$$
\begin{tikzcd}
\RR \arrow[r,"f"] &amp; \RR
\end{tikzcd}
$$
```

If your site already runs KaTeX auto-render, put KaTikZ first so it can pick up the diagrams.

### Jekyll on GitHub Pages

Add the same script line to the `<head>` of your shared Jekyll layout. If your theme has a custom head include, you can put the line there instead. For example, Cayman uses [`_includes/head-custom.html`](https://github.com/pages-themes/cayman/blob/v0.2.0/_layouts/default.html).

Put `$$` on its own lines, with blank lines separating the display from surrounding Markdown. Jekyll's default Kramdown parser preserves the diagram as display math, and KaTikZ renders it in the browser.

```markdown
$$
\begin{tikzcd}
A \arrow[r,"f"] & B
\end{tikzcd}
$$
```

Kramdown treats the backslashes in `\[` and `\]` as Markdown escapes in ordinary text. Use `$$...$$` in Markdown, or put `\[...\]` inside a raw HTML block. A fenced `tikzcd` block also works, including on sites that use another Markdown parser.

## 2. Render Markdown in VS Code

1. [Download the KaTikZ extension (`.vsix`)](https://github.com/pzhoumath/KaTikZ/releases/latest/download/katikz.vsix).
2. In VS Code, open the Extensions view, choose **Install from VSIX…** from its menu, and select the download.
3. Open a `.md` file and run **Markdown: Open Preview to the Side**.

The preview supports the same inline and display delimiters, KaTeX macros, and fenced `tikzcd` and `tikzpicture` blocks. [Try the example Markdown](demo/example.md).

<details>
<summary>Build from source</summary>

With Node.js 20 or newer, run `npm ci`, `npm test`, and `npm run build`. The build generates the browser bundle, both playgrounds, and the staged extension in `dist/vscode`. Package that directory with `npx @vscode/vsce package --no-dependencies`.

For apps that pass Markdown strings directly to `KaTikZ.renderMarkdown`, `dist/katikz-md.js` is the Markdown adapter. Load KaTeX and markdown-it before it.

</details>

KaTikZ is named in homage to [KaTeX](https://katex.org/) and [Khan Academy](https://www.khanacademy.org/).

[Third-party licenses for KaTeX and markdown-it](THIRD-PARTY-NOTICES.txt)
