// TikZ.js Markdown adapter. Capture TeX before Markdown processes backslashes.
(function (root, plugin) {
  if (typeof module === "object" && module.exports) module.exports = plugin;
  else root.tikzMarkdown = plugin;
})(globalThis, function tikzMarkdown(md) {
  const escape = md.utils.escapeHtml;
  function read(src, inline) {
    const bare = /^\\begin\{(tikzcd|tikzpicture)\}/.exec(src);
    const pair = bare
      ? ["", "\\end{" + bare[1] + "}"]
      : src.startsWith("$$")
        ? ["$$", "$$"]
        : src.startsWith("\\[")
          ? ["\\[", "\\]"]
          : inline && src.startsWith("\\(")
            ? ["\\(", "\\)"]
            : inline && /^\$(?![\s$])/.test(src)
              ? ["$", "$"]
              : null;
    if (!pair) return;
    const [open, close] = pair;
    let i = open.length, depth = 0;
    for (; i < src.length; i++) {
      if (open === "$" && src[i] === "\n") return;
      if (depth === 0 && src.startsWith(close, i)) {
        if (open === "$" && (/\s/.test(src[i - 1]) || /\d/.test(src[i + 1])))
          return;
        let end = i + close.length,
          body = src.slice(open.length, bare ? end : i).trim();
        if (!body) return;
        let display = open !== "$" && open !== "\\(";
        let kind =
          (/^\\begin\{(tikzcd|tikzpicture)\}/.exec(body)?.[1] ||
            (/^\\tikz\b/.test(body) ? "tikzpicture" : null));
        return { end, body, display, kind };
      }
      if (src[i] === "\\") i++;
      else if (open === "$" && src[i] === "{") depth++;
      else if (open === "$" && src[i] === "}") depth = Math.max(0, depth - 1);
    }
  }
  function block(state, line, last, silent) {
    if (state.sCount[line] - state.blkIndent >= 4) return false;
    const pos = state.bMarks[line] + state.tShift[line];
    if (!["$", "\\"].includes(state.src[pos])) return false;
    const t = read(state.src.slice(pos, state.eMarks[last - 1]), false);
    if (!t) return false;
    const end = pos + t.end;
    let l = line;
    while (l < last && state.eMarks[l] < end) l++;
    if (l >= last || state.src.slice(end, state.eMarks[l]).trim()) return false;
    if (silent) return true;
    const tok = state.push("tikzjs_math", "", 0);
    tok.meta = t;
    tok.map = [line, l + 1];
    state.line = l + 1;
    return true;
  }
  function inline(state, silent) {
    if (!["$", "\\"].includes(state.src[state.pos])) return false;
    const t = read(state.src.slice(state.pos, state.posMax), true);
    if (!t) return false;
    if (!silent) state.push("tikzjs_math", "", 0).meta = t;
    state.pos += t.end;
    return true;
  }
  md.block.ruler.before("fence", "tikzjs_display", block, {
    alt: ["paragraph", "reference", "blockquote", "list"],
  });
  md.inline.ruler.before("escape", "tikzjs_inline", inline);
  function diagram(kind, body, line) {
    return (
      '<pre class="code-line" data-line="' +
      line +
      '"><code class="language-' +
      kind +
      '">' +
      escape(body) +
      "</code></pre>\n"
    );
  }
  md.renderer.rules.tikzjs_math = (tokens, i) => {
    const tok = tokens[i],
      { body, display, kind } = tok.meta;
    if (kind && display) return diagram(kind, body, tok.map?.[0] ?? 0);
    if (kind) return `<span class="math-diagram" data-tikz-diagram="${kind}" data-display="false">${escape(body)}</span>`;
    return (
      '<span class="tikzjs-formula" data-display="' +
      display +
      '">' +
      escape(body) +
      "</span>"
    );
  };
  const original = md.renderer.rules.fence;
  md.renderer.rules.fence = function (tokens, i, ...args) {
    const t = tokens[i],
      kind = t.info.trim().split(/\s+/)[0];
    return /^(tikzcd|tikzpicture|tikz-picture|tikz)$/.test(kind)
      ? diagram(kind, t.content, t.map?.[0] ?? 0)
      : original.call(this, tokens, i, ...args);
  };
  return md;
});
