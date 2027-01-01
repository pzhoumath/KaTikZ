# KaTikZ

Render LaTeX math with KaTeX and draw a subset of `tikzcd` and `tikzpicture` on websites and in VS Code Markdown previews.

## 1. Add KaTikZ to a website

**Add this one line to your HTML `<head>`.** It includes KaTeX, its stylesheet, and its fonts.

```html
<script defer src="https://pzhoumath.github.io/KaTikZ/dist/katikz-auto.js"></script>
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

If your site already runs KaTeX auto-render, put KaTikZ first so it can pick up the diagrams. For Markdown-generated pages, preserve the TeX delimiters in the output HTML or use a fenced `tikzcd` or `tikzpicture` block. [Try the live HTML example](https://pzhoumath.github.io/KaTikZ/demo/auto.html).

## 2. Render Markdown in VS Code

1. [Download the KaTikZ extension (`.vsix`)](https://github.com/pzhoumath/KaTikZ/releases/latest/download/katikz.vsix).
2. In VS Code, open the Extensions view, choose **Install from VSIX…** from its menu, and select the download.
3. Open a `.md` file and run **Markdown: Open Preview to the Side**.

The preview supports the same inline and display delimiters, KaTeX macros, and fenced `tikzcd` and `tikzpicture` blocks. [Try the example Markdown](demo/example.md).

<details>
<summary>Build from source</summary>

With Node.js 20 or newer, run `npm ci`, `npm test`, and `npm run build`. The build generates the browser bundle, the offline playground, and the staged extension in `dist/vscode`. Package that directory with `npx @vscode/vsce package --no-dependencies`.

</details>

KaTikZ is named in homage to [KaTeX](https://katex.org/) and [Khan Academy](https://www.khanacademy.org/).
