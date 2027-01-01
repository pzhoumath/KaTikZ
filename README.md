# KaTikZ

Write commutative diagrams and drawings alongside formulas in Markdown. KaTikZ renders a subset of `tikzcd` and `tikzpicture` in the browser using SVG for geometry and KaTeX for math.

**[Download the offline playground](https://github.com/pzhoumath/KaTikZ/raw/refs/heads/main/index.html)** · [Example Markdown](demo/example.md) · [Browser script](dist/katikz.js)

Open the downloaded `index.html` in a browser. Change `pos=.25` to `pos=.75` and watch the dot travel up the blue strand. You can also open a local Markdown file, edit it, and save a copy. The playground includes the scripts and fonts and processes your notes locally.

![KaTikZ editor and live preview of a Cartesian square, the base change map, and a decorated crossing](demo/preview.png)

## Write a diagram

```markdown
$$
\begin{tikzcd}
X' \arrow[r,"g'"] \arrow[d,"f'"'] & X \arrow[d,"f"] \\
Y' \arrow[r,"g"'] & Y
\end{tikzcd}
$$
```

Each diagram gets its own display. You can also use `\[ ... \]`, a bare environment, or a fenced code block tagged `tikzcd` or `tikzpicture`. Inside a tagged fence, the environment wrapper is optional. For inline math use `$...$` or `\(...\)`.

## Use it on a website

For a standalone playground, serve `index.html` as a static page. For GitHub Pages you can copy it into your site's publishing directory as `playground.html`.

For an existing site, load KaTeX's CSS and JavaScript, markdown-it, and [dist/katikz.js](dist/katikz.js) in that order. This example uses the local dependencies installed by `npm ci` and runs from the project root.

```html
<link rel="stylesheet" href="node_modules/katex/dist/katex.min.css">
<script src="node_modules/katex/dist/katex.min.js"></script>
<script src="node_modules/markdown-it/dist/browser/markdown-it.umd.min.js"></script>
<script src="dist/katikz.js"></script>

<article id="notes"></article>
<script>
  const source = String.raw`
$$
\begin{tikzcd}
A \arrow[r,bend left,"F"] & B \arrow[l,bend left,"G"]
\end{tikzcd}
$$
`;
  KaTikZ.renderMarkdown(source, document.getElementById("notes"));
</script>
```

**Jekyll** users can keep the existing Markdown pipeline for fenced diagrams. Load KaTeX CSS, KaTeX JS and `katikz.js` in the layout. On page load KaTikZ scans blocks such as `<pre><code class="language-tikzcd">`. Check that your syntax highlighter preserves the language class on the code or pre element. For dollar or bracket displays, pass the original Markdown to `renderMarkdown` before another parser consumes backslashes or math delimiters. GitHub's own README viewer shows the screenshot above and does not run this script.

## How it works

1. [The markdown-it plugin](src/markdown.js) recognizes diagram environments before Markdown can interpret the contents. It separates ordinary math from diagram source.
2. [The renderer](src/renderer.js) lays out diagram cells, routes arrows and draws paths in SVG. KaTeX typesets the labels and formulas.
3. To draw just one diagram, call `KaTikZ.render(body, "tikzcd", element)` with the environment body and a visible container. Use `KaTikZ.scan(container)` after inserting new tagged code blocks.

KaTikZ implements common syntax directly in JavaScript. Examples include labeled and bent arrows, coordinate paths, circles, nodes and dots along curves. Arbitrary TeX macros, TikZ libraries and styles can be missing or approximated. Check the output visually, especially arrow directions and label placement. Use trusted inputs.

## Build and test

With Node.js 20+ and npm installed, run

```sh
npm ci
npm test
npm run build
```

Edit the source in `src/`, the [playground template](demo/template.html) or the [example](demo/example.md). The build regenerates `dist/katikz.js`, `index.html` and the extension staging directory.

### VS Code Markdown preview

After building, package the extension locally with

```sh
cd dist/vscode
npx @vscode/vsce package --no-dependencies --allow-missing-repository
```

In VS Code, run **Extensions: Install from VSIX…**, select the resulting file, open `demo/example.md` and run **Markdown: Open Preview to the Side**.

The standalone playground includes third-party notices for KaTeX and markdown-it.

## Acknowledgment

KaTikZ is named in homage to [KaTeX](https://katex.org/) and [Khan Academy](https://www.khanacademy.org/), whose commitment to making mathematics freely accessible inspires this project.
