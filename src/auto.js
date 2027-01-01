(() => {
  const api = window.KaTikZ;
  const katex = window.katex;
  const existingFonts = new Set(document.fonts);
  const style = document.createElement("style");
  if (document.currentScript?.nonce) style.nonce = document.currentScript.nonce;
  style.textContent = /*KATEX_CSS*/ "";
  document.head.append(style);
  const fonts = [...(document.fonts || [])].filter((font) => !existingFonts.has(font));

  const ignored = "script,noscript,style,textarea,pre,code,option,svg,math," +
    ".katex,.katex-display,.katex-error,.tikzjs-formula,.math-diagram,.katikz-auto-math";
  const closers = { "$$": "$$", "\\[": "\\]", "\\(": "\\)", "$": "$" };

  function endOfMath(text, start, close) {
    let depth = 0;
    for (let i = start; i < text.length; i++) {
      if (close === "$" && (text[i] === "\n" || (depth === 0 && text.startsWith("$$", i)))) return -1;
      if (depth === 0 && text.startsWith(close, i)) {
        if (close === "$" && (/\s/.test(text[i - 1]) || /\d/.test(text[i + 1] || ""))) return -1;
        return i;
      }
      if (text[i] === "\\") i++;
      else if (text[i] === "%" && close !== "$" && close !== "\\)") {
        i = text.indexOf("\n", i);
        if (i < 0) return -1;
      } else if (text[i] === "{") depth++;
      else if (text[i] === "}") depth = Math.max(0, depth - 1);
    }
    return -1;
  }

  function replaceMath(nodes, transform) {
    const text = nodes.map((node) => node.data).join("");
    const openings = /\\begin\{(tikzcd|tikzpicture|equation|align|alignat|gather|CD)\}|\\\[|\\\(|\$\$?/g;
    const fragment = document.createDocumentFragment();
    let last = 0;
    for (let match; (match = openings.exec(text));) {
      const [open, environment] = match;
      const start = match.index;
      let preceding = start;
      while (text[preceding - 1] === "\\") preceding--;
      if ((start - preceding) % 2 || (open === "$" && text[start - 1] === "$")) continue;
      const bodyStart = start + open.length;
      if (open === "$" && /\s/.test(text[bodyStart] || "")) continue;
      const close = environment ? `\\end{${environment}}` : closers[open];
      const bodyEnd = endOfMath(text, bodyStart, close);
      if (bodyEnd < 0) continue;
      const end = bodyEnd + close.length;
      openings.lastIndex = end;
      const body = (environment ? text.slice(start, end) : text.slice(bodyStart, bodyEnd)).trim();
      const display = open !== "$" && open !== "\\(";
      const replacement = body && transform(body, display);
      if (!replacement) continue;
      fragment.append(text.slice(last, start), replacement);
      last = end;
    }
    if (!last) return;
    fragment.append(text.slice(last));
    nodes[0].replaceWith(fragment);
    for (const node of nodes.slice(1)) node.remove();
  }

  function scanText(element, transform) {
    if (element.closest(ignored) || element.isContentEditable) return;
    for (let node = element.firstChild; node;) {
      if (node.nodeType === Node.TEXT_NODE) {
        const nodes = [node];
        while ((node = node.nextSibling)?.nodeType === Node.TEXT_NODE) nodes.push(node);
        replaceMath(nodes, transform);
      } else {
        if (node.nodeType === Node.ELEMENT_NODE) scanText(node, transform);
        node = node.nextSibling;
      }
    }
  }

  function captureDiagrams(root) {
    const diagrams = [];
    scanText(root, (body, display) => {
      const kind = /^\\begin\{(tikzcd|tikzpicture)\}/.exec(body)?.[1] ||
        (/^\\tikz\b/.test(body) ? "tikzpicture" : null);
      if (!kind) return;
      const box = document.createElement("span");
      box.className = "math-diagram";
      if (display) box.style.display = "block";
      diagrams.push({ body, kind, box, inline: !display });
      return box;
    });
    return diagrams;
  }

  async function renderPage(root, diagrams) {
    const macros = {};
    scanText(root, (body, displayMode) => {
      const span = document.createElement("span");
      span.className = "katikz-auto-math";
      try {
        katex.render(body, span, { displayMode, macros, trust: false, maxSize: 20, maxExpand: 500 });
        return span;
      } catch (error) {
        if (!(error instanceof katex.ParseError)) throw error;
      }
    });

    // Diagram geometry depends on the measured widths of KaTeX labels.
    await Promise.allSettled(fonts.map((font) => font.load()));
    for (const { body, kind, box, inline } of diagrams) {
      try {
        api.render(body, kind, box, { inline });
      } catch (error) {
        box.textContent = "Diagram: " + error.message;
        box.style.color = "indianred";
      }
    }
    api.scan(root);
  }

  api.autoRender = (root = document.body) => renderPage(root, captureDiagrams(root));

  let diagrams;
  function capture() {
    diagrams ??= captureDiagrams(document.body);
  }
  function finish() {
    if (!diagrams) return;
    void renderPage(document.body, diagrams);
    diagrams = null;
  }
  function onReady() {
    capture();
    // Let any existing KaTeX page-load handlers apply their own math options.
    setTimeout(finish, 0);
  }
  if (document.readyState !== "loading") capture();
  if (document.readyState === "complete") finish();
  else {
    document.addEventListener("DOMContentLoaded", onReady, { once: true });
    window.addEventListener("load", finish, { once: true });
  }
})();
