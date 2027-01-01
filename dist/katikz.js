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

;
// Small TikZ subset, implemented with browser geometry and KaTeX.
(() => {
  const initialKaTeX = window.katex;
  const diagramErrors = new WeakMap();
  const fail = (x) => {
    throw Error(x);
  };
  function split(s, sep) {
    let level = 0,
      quoted = false,
      a = [""];
    for (let i = 0; i < s.length; i++) {
      let c = s[i];
      if (!level && !quoted && s.startsWith(sep, i)) {
        a.push("");
        i += sep.length - 1;
        continue;
      }
      if (c === "\\" && i + 1 < s.length) c += s[++i];
      if (c === '"') quoted = !quoted;
      if (!quoted) {
        if ("{[".includes(c)) level++;
        if ("}]".includes(c)) level--;
      }
      a[a.length - 1] += c;
    }
    if (level || quoted) fail("Unbalanced braces, brackets or quotes");
    return a.map((x) => x.trim());
  }

  const macros = {
    "\\wt": "\\widetilde",
    "\\ud": "\\underline",
    "\\fg": "\\mathfrak{g}",
    "\\Id": "\\mathrm{Id}",
    "\\act": "\\text{act}",
    "\\Vit": "\\mathsf{Vit}",
    "\\MCB": "{\\mathcal M^\\times}",
    "\\RM": "\\setminus",
    "\\cG": "\\mathcal{G}",
    "\\bfi": "\\mathbf{i}",
    "\\bfT": "\\mathbf{T}",
    "\\bfW": "\\mathbf{W}",
    "\\D": "\\mathcal{D}",
    "\\protect": "",
    "\\ootimes": "\\mathbin{\\bigcirc\\!\\!\\!\\!\\otimes}",
    "\\onestop": "\\circ\\!\\scriptscriptstyle\\blacksquare",
    "\\twostop": "\\scriptscriptstyle\\blacksquare\\!\\circ\\!\\blacksquare",
    "\\Tilde": "\\tilde",
    "\\bm": "\\boldsymbol",
  };
  for (const c of "HIVUCSP RT".replace(" ", ""))
    macros["\\" + c] = "\\mathbb{" + c + "}";
  for (const c of "abcdefghijklmnopqrstuvwxyz")
    macros["\\" + c + "cal"] = "\\mathcal{" + c.toUpperCase() + "}";
  for (const c of ["Sym", "Coh", "Hom", "LGr", "coev", "graph"])
    macros["\\" + c] = "\\operatorname{" + c + "}";
  function style(s) {
    let o = { color: "currentColor", bend: 0, width: 1.35 };
    for (let p of split(s || "", ",")) {
      if (!p) continue;
      let m;
      if (/^[udrl]+$/.test(p)) o.dir = p;
      else if ((m = p.match(/^(from|to)=(\d+)-(\d+)$/)))
        o[m[1]] = [+m[2] - 1, +m[3] - 1];
      else if (p === "phantom") o.phantom = true;
      else if (p === "very near start") o.position = 0.13;
      else if (p === "rightharpoonup") o.harpoon = true;
      else if ((m = p.match(/^(out|in)=(-?\d+)$/))) o[m[1]] = Number(m[2]);
      else if (
        (m = p.match(/^(xshift|shift left|shift right)=(-?[\d.]+)(ex|em|pt)$/))
      )
        o[m[1] === "xshift" ? "dx" : "offset"] =
          Number(m[2]) *
          { ex: 8, em: 16, pt: 1.33 }[m[3]] *
          (m[1] === "shift right" ? -1 : 1);
      else if (
        (m = p.match(
          /^"(.+)"\s*(')?(?:\s*(?:above|below|left|right|description))?$/,
        ))
      ) {
        o.label = m[1];
        o.center = p.endsWith("description");
        o.swap = !!m[2] || /below|right$/.test(p.slice(p.lastIndexOf('"') + 1));
      } else if ((m = p.match(/^bend (left|right)(?:\s*=\s*(\d+))?$/)))
        o.bend = (m[1] === "left" ? 1 : -1) * Number(m[2] || 30);
      else if (
        ["->", "<-", "<->", "-", "=>", "hook", "two heads", "mapsto"].includes(
          p,
        )
      )
        o.tip = p;
      else if (p === "dashed" || p === "dotted")
        o.dash = p === "dashed" ? "5 4" : "1 3";
      else if (p === "thick" || p === "very thick")
        o.width = p === "thick" ? 2 : 3;
      else if (p === "swap" || p === "'") o.swap = true;
      else if (p === "no head") o.tip = "-";
      else if (p === "equal") {
        o.tip = "-";
        o.double = true;
      } else if (
        (m = p.match(
          /^(?:(fill|draw|color)\s*=\s*)?(black|red|blue|green|gray|purple|orange|teal|brown|magenta|cyan|white|none)$/,
        ))
      ) {
        if (m[1] === "fill") o.fill = m[2];
        else if (m[1] === "draw") o.stroke = m[2];
        else o.color = m[2];
      } else fail("Unsupported option: " + p);
    }
    return o;
  }

  function closing(s, start = 0) {
    const a = s[start],
      b = { "{": "}", "[": "]", "(": ")" }[a];
    let d = 0;
    for (let i = start; i < s.length; i++) {
      if (s[i] === "\\") {
        i++;
        continue;
      }
      if (a !== "{" && s[i] === "{") {
        i = closing(s, i);
        continue;
      }
      if (s[i] === a) d++;
      else if (s[i] === b && !--d) return i;
    }
    fail("Unclosed " + s.slice(start, start + 40));
  }
  class Reader {
    constructor(s) {
      this.s = s.trim();
    }
    eat(re) {
      const m = re.exec(this.s);
      if (m) {
        this.s = this.s.slice(m[0].length).trimStart();
        return m;
      }
    }
    group(a = "{") {
      if (this.s[0] !== a)
        fail("Expected " + a + " near " + this.s.slice(0, 60));
      let i = closing(this.s),
        g = this.s.slice(1, i);
      this.s = this.s.slice(i + 1).trimStart();
      return g.trim();
    }
    opt() {
      let arr = [];
      while (this.s[0] === "[") arr.push(this.group("["));
      return arr.join(",");
    }
    statement() {
      let d = 0;
      for (let i = 0; i < this.s.length; i++) {
        const c = this.s[i];
        if (c === "\\") {
          i++;
          continue;
        }
        if (c === "{") d++;
        if (c === "}") d--;
        if (!d && c === ";") {
          const v = this.s.slice(0, i);
          this.s = this.s.slice(i + 1).trimStart();
          return v;
        }
      }
      fail("Missing semicolon near " + this.s.slice(0, 40));
    }
  }
  const radians = Math.PI / 180;
  function number(raw) {
    let str = String(raw).replace(/[{}]/g, "").replace(/\s+/g, "");
    if (str.length > 512) fail("Expression too long");
    const take = (re) => {
      let m = str.match(re);
      if (m) {
        str = str.slice(m[0].length);
        return m[0];
      }
    };
    function atom() {
      if (take(/^\+/)) return atom();
      if (take(/^-/)) return -atom();
      let f = take(/^[A-Za-z]+/),
        n;
      if (take(/^\(/)) {
        let a = sum(),
          b = take(/^,/) ? sum() : 0;
        if (!take(/^\)/)) fail("Bad expression " + raw);
        n = f
          ? {
              exp: Math.exp,
              sqrt: Math.sqrt,
              sin: (x) => Math.sin(x * radians),
              cos: (x) => Math.cos(x * radians),
              mod: (x, y) => x % y,
              abs: Math.abs,
              max: Math.max,
              min: Math.min,
            }[f]?.(a, b)
          : a;
      } else n = f === "pi" ? Math.PI : Number(take(/^(?:\d+\.?\d*|\.\d+)/));
      if (take(/^\^/)) n **= atom();
      return n;
    }
    function product() {
      let x = atom(),
        op;
      while ((op = take(/^[*/]/))) x = op === "*" ? x * atom() : x / atom();
      return x;
    }
    function sum() {
      let x = product(),
        op;
      while ((op = take(/^[+-]/))) x += op === "+" ? product() : -product();
      return x;
    }
    const result = sum();
    if (str || !Number.isFinite(result) || Math.abs(result) > 1e6)
      fail("Invalid number " + raw);
    return result;
  }
  function unit(x, scale = 1.333) {
    let v = String(x).trim().replace(/[{}]/g, ""),
      m = v.match(/(cm|mm|pt|em|ex|in|px|bp)$/);
    return (
      number(m ? v.slice(0, -m[1].length) : v) *
      (m
        ? {
            cm: 42,
            mm: 4.2,
            pt: 1.47,
            em: 16,
            ex: 8,
            in: 106.68,
            px: 1,
            bp: 1.48,
          }[m[1]]
        : scale)
    );
  }
  function color(v) {
    const table = {
      cone: "#1450aa",
      ctwo: "#be2828",
      cdel: "#14823c",
      kblue: "#194dbf",
      kgreen: "#0d8c40",
      korange: "#d9730d",
      BrickRed: "#b63229",
      bdr: "#d0021b",
      stopg: "#7ed321",
      violet: "#800080",
      green: "#00e000",
      purple: "#bf0040",
      orange: "#ff8000",
      gray: "#808080",
      teal: "#008080",
      brown: "#bf8040",
      cyan: "#00ffff",
      magenta: "#ff00ff",
      black: "#000000",
      blue: "#0000ff",
      red: "#ff0000",
      white: "#ffffff",
      yellow: "#ffff00",
      pink: "#ffbfbf",
      lime: "#bfff00",
      olive: "#808000",
      darkgray: "#404040",
      lightgray: "#bfbfbf",
      ForestGreen: "#228b22",
      RoyalBlue: "#4169e1",
    };
    if (v === "none" || v === "currentColor") return v;
    if (/^\{?rgb/.test(v)) {
      let nums = v.match(/[\d.]+/g);
      return "rgb(" + nums.slice(-3).join(",") + ")";
    }
    const [a, p, b = "white"] = v.split("!");
    if (!Object.hasOwn(table, a)) return;
    if (!p)
      return ["red", "blue", "white", "black", "gray"].includes(a)
        ? a
        : table[a];
    if (!Object.hasOwn(table, b) || !/^\d+$/.test(p)) return;
    return (
      "rgb(" +
      [1, 3, 5]
        .map((i) =>
          Math.round(
            (parseInt(table[a].slice(i, i + 2), 16) * p) / 100 +
              parseInt(table[b].slice(i, i + 2), 16) * (1 - p / 100),
          ),
        )
        .join(",") +
      ")"
    );
  }
  let nextClip = 0;

  function draw(code, kind, host, { inline = false, pageMacros } = {}) {
    const katex = window.katex || initialKaTeX;
    const labelMacros = { ...macros, ...pageMacros };
    let s = code
        .trim()
        .replace(/(^|[^\\])%[^\n]*/g, "$1")
        .trim(),
      opts = "";
    const env = s.match(
      /^\\begin\{(tikzcd|tikzpicture)\}\s*([\s\S]*)\\end\{\1\}$/,
    );
    if (env) {
      kind = env[1];
      s = env[2].trim();
    }
    if (/^\\tikz\b/.test(s)) s = s.replace(/^\\tikz\s*/, "");
    if (s.startsWith("[")) {
      let i = closing(s, 0);
      opts = s.slice(1, i);
      s = s.slice(i + 1).trim();
    }
    const stage = document.createElement("span"),
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    stage.style.cssText =
      "display:block;position:relative;margin:16px auto;line-height:normal;font-size:16px;text-align:left;white-space:nowrap";
    host.style.overflowX = "auto";
    if (inline) {
      host.style.display = "inline-block";
      host.style.verticalAlign = "middle";
      host.style.maxWidth = "100%";
      stage.style.margin = "0";
      stage.style.fontSize = "inherit";
    }
    host.replaceChildren(stage);
    stage.append(svg);
    svg.style.cssText =
      "position:absolute;left:0;top:0;overflow:visible;max-width:none";
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    function bound(x, y, w = 0, h = 0) {
      left = Math.min(left, x - w / 2);
      right = Math.max(right, x + w / 2);
      top = Math.min(top, y - h / 2);
      bottom = Math.max(bottom, y + h / 2);
    }
    const labels = [];
    function label(tex) {
      const el = document.createElement("span");
      el.style.cssText =
        "position:absolute;display:block;width:max-content;transform:translate(-50%,-50%)";
      stage.append(el);
      if (tex.startsWith("{") && tex.endsWith("}")) tex = tex.slice(1, -1);
      const rotation = tex.match(/\\rotatebox\{(-?[\d.]+)\}\{\$([^$]+)\$\}/);
      if (rotation) {
        tex = tex.replace(rotation[0], rotation[2]);
        el.style.transform += " rotate(" + -Number(rotation[1]) + "deg)";
      }
      tex = tex
        .replace(/\\cal\s*\{/g, "\\mathcal{")
        .replace(/\\frak\s*\{/g, "\\mathfrak{")
        .replace(/\\\(|\\\)/g, "")
        .replace(/#(\d)/g, "\\#$1");
      katex.render(tex.replace(/^\$|\$$/g, ""), el, {
        macros: labelMacros,
        trust: false,
        maxSize: 20,
        maxExpand: 500,
      });
      const w = el.offsetWidth,
        h = el.offsetHeight;
      return {
        w,
        h,
        put(x, y) {
          bound(x, y, w, h);
          labels.push([el, x, y]);
          return { x, y, w, h };
        },
      };
    }
    function shape(type, attrs) {
      const e = document.createElementNS(svg.namespaceURI, type);
      for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, v);
      svg.append(e);
      return e;
    }
    function edge(a, b, o) {
      const dx = b.x - a.x,
        dy = b.y - a.y,
        d = Math.hypot(dx, dy);
      if (!d) fail("Self-loops are unsupported");
      const nx = dy / d,
        ny = -dx / d;
      const shift = (p) => ({
        ...p,
        x: p.x + (o.dx || 0) + nx * (o.offset || 0),
        y: p.y + ny * (o.offset || 0),
      });
      a = shift(a);
      b = shift(b);
      const k =
        (Math.tan(
          ((o.out !== undefined ? (o.out + (o.in ?? 180) - 180) / 2 : o.bend) *
            Math.PI) /
            180,
        ) *
          d) /
        2;
      if (!Number.isFinite(k) || Math.abs(k) > 5000) fail("Bend is too large");
      let cx = (a.x + b.x) / 2 + k * nx,
        cy = (a.y + b.y) / 2 + k * ny;
      function clip(p) {
        if (!p.w) return p;
        const x = cx - p.x,
          y = cy - p.y,
          t = Math.min(
            (p.w / 2 + 6) / Math.abs(x),
            (p.h / 2 + 4) / Math.abs(y),
          );
        return { x: p.x + t * x, y: p.y + t * y };
      }
      a = clip(a);
      b = clip(b);
      // Reserve space for the rounded tail along the clipped shaft tangent.
      let hook = "";
      if (o.tip === "hook" && !o.phantom) {
        const t = Math.atan2(cy - a.y, cx - a.x),
          u = Math.cos(t),
          v = Math.sin(t);
        const r = Math.min(3.2, Math.hypot(cx - a.x, cy - a.y) / 3);
        a = { x: a.x + r * u, y: a.y + r * v };
        const x = a.x + 2 * r * v,
          y = a.y - 2 * r * u;
        hook =
          "M" + x + " " + y + " A" + r + " " + r + " 0 0 0 " + a.x + " " + a.y;
        bound(x, y, 2 * r, 2 * r);
      }
      bound(a.x, a.y);
      bound(b.x, b.y);
      bound(cx, cy);
      const path = (d, dash = "none") =>
        shape("path", {
          d,
          stroke: o.stroke ?? o.color,
          "stroke-width": o.width,
          "stroke-dasharray": dash,
          fill: "none",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        });
      if (!o.phantom)
        for (let shift of o.double || o.tip === "=>" ? [-2, 2] : [0]) {
          const x = nx * shift,
            y = ny * shift;
          path(
            (hook || "M" + (a.x + x) + " " + (a.y + y)) +
              " Q" +
              (cx + x) +
              " " +
              (cy + y) +
              " " +
              (b.x + x) +
              " " +
              (b.y + y),
            o.dash,
          );
        }
      function tip(p, offset = 0) {
        const t = Math.atan2(p.y - cy, p.x - cx),
          u = Math.cos(t),
          v = Math.sin(t),
          x = p.x - offset * u,
          y = p.y - offset * v;
        path(
          "M" +
            (x - 7 * u - 3 * v) +
            " " +
            (y - 7 * v + 3 * u) +
            " L" +
            x +
            " " +
            y +
            (o.harpoon
              ? ""
              : " L" + (x - 7 * u + 3 * v) + " " + (y - 7 * v - 3 * u)),
        );
      }
      if (!o.phantom && o.tip !== "-" && o.tip !== "<-") tip(b);
      if (["<-", "<->"].includes(o.tip)) tip(a);
      if (o.tip === "two heads") tip(b, 5);
      if (o.tip === "mapsto")
        path(
          "M" +
            (a.x + 5 * nx) +
            " " +
            (a.y + 5 * ny) +
            " L" +
            (a.x - 5 * nx) +
            " " +
            (a.y - 5 * ny),
        );

      if (o.label) {
        const l = label("\\scriptstyle " + o.label),
          gap =
            (4 + (Math.abs(nx) * l.w) / 2 + (Math.abs(ny) * l.h) / 2) *
            (o.swap ? -1 : 1);
        const t = o.position ?? 0.5,
          q = 1 - t;
        l.put(
          q * q * a.x +
            2 * t * q * cx +
            t * t * b.x +
            nx * (o.center ? 0 : gap),
          q * q * a.y +
            2 * t * q * cy +
            t * t * b.y +
            ny * (o.center ? 0 : gap),
        );
      }
    }
    if (kind === "tikzcd") {
      let gx = 78,
        gy = 54;
      for (const p of split(opts, ",").filter(Boolean)) {
        const m = p.match(
          /^(row|column) sep\s*=\s*(small|large|huge|normal|[\d.]+(?:em|pt|cm))$/,
        );
        if (!m) fail("Unsupported spacing: " + p);
        const n =
          { small: 38, large: 102, huge: 136, normal: 70 }[m[2]] ||
          parseFloat(m[2]) * { em: 16, pt: 1.33, cm: 38 }[m[2].slice(-2)];
        if (m[1] === "row") gy = n;
        else gx = n;
      }
      const rows = split(s, "\\\\").map((row) => split(row, "&")),
        arrows = [],
        widths = [],
        heights = [];
      const cells = rows.map((row, i) =>
        row.map((cell, j) => {
          let chunks = cell.split(/\\(?:arrow|ar)\s*(?=\[)/),
            text = chunks.shift().trim();
          for (const arg of chunks) {
            if (!/^\[[\s\S]*\]\s*[.,]?$/.test(arg))
              fail("Expected an arrow in square brackets");
            let o = style(arg.trim().replace(/[.,]$/, "").slice(1, -1));
            if (!o.dir && !o.to) fail("Missing arrow direction");
            arrows.push([i, j, o]);
          }
          const l = label(text || "{}");
          widths[j] = Math.max(widths[j] || 0, l.w);
          heights[i] = Math.max(heights[i] || 0, l.h);
          return l;
        }),
      );
      function centers(sizes, gap) {
        let x = 0;
        return sizes.map((n) => {
          x += n + gap;
          return x - gap - n / 2;
        });
      }
      let xs = centers(widths, gx),
        ys = centers(heights, gy);
      const points = cells.map((row, i) =>
        row.map((l, j) => l.put(xs[j], ys[i])),
      );
      for (const [i, j, o] of arrows) {
        const [ii, jj] = o.from || [i, j];
        let [r, c] = o.to || [ii, jj];
        for (const dir of o.dir || "") {
          r += (dir === "d") - (dir === "u");
          c += (dir === "r") - (dir === "l");
        }
        const to = points[r]?.[c];
        if (!to) fail("Arrow leaves the grid: " + o.dir);
        edge(points[ii][jj], to, o);
      }
    } else {
      // Expand bounded, diagram-local TeX constructs. Never execute source as JS.
      let budget = 320000;
      function tick(n = 1) {
        if ((budget -= n) < 0) fail("Diagram exceeds work limit");
      }
      const vars = new Map([
          ["sca", "1.5"],
          ["sayNumberColor", "black"],
        ]),
        counters = { sayCounter: 1, shLeft: 0, shRight: 0 };
      let templates = [];
      if (/\\shN\b/.test(s)) {
        const sh = {
          shN: 6,
          shNL: 3,
          shNR: 3,
          shNOne: 3,
          shNROut: 4,
          shDashOut: 5,
          shList: "1,4,5",
          ...window.MathDiagrams?.shuffle,
        };
        for (const [k, v] of Object.entries(sh)) vars.set(k, String(v));
        templates.push(
          "Shuffle preview uses n=" + sh.shN + ", left indices " + sh.shList,
        );
      }
      if (/#\d/.test(s))
        templates.push("Unbound macro parameters shown literally");
      if (s.includes("sayCounter")) templates.push("Sample counter value 1");
      const macrosLocal = new Map();
      macrosLocal.set("disk", {
        n: 0,
        body: "\n  \\draw[bdr,line width=1.2pt] (0,0) circle (1.5);\n  \\foreach \\a in {90,210,330}{\\draw[white,line width=2.4pt] (\\a-7:1.5) arc (\\a-7:\\a+7:1.5);\n    \\draw[stopg,line width=1.8pt,dash pattern=on 2pt off 2pt] (\\a-7:1.5) arc (\\a-7:\\a+7:1.5);}",
      });
      macrosLocal.set("band", {
        n: 1,
        body: "\n  \\draw[thick] (0,0)--(12,0);\n  \\draw[thick] (0,3)--(12,3);\n  \\draw[dotted] (0,0)--(0,3);\n  \\draw[dotted] (12,0)--(12,3);\n  \\draw[dashed] (5,0)--(5,3);\n  \\draw[dashed] (7,0)--(7,3);\n  \\node at (6,1.5) {$A$};\n  \\ifnum#1=1\\relax\n    \\fill[red] (3.3,2.93) rectangle (3.7,3.07);\n    \\fill[red] (8.3,-0.07) rectangle (8.7,0.07);\n  \\fi\n",
      });
      function subst(t, v) {
        for (let i = 0; i < 12; i++) {
          const old = t;
          t = t
            .replace(/\\arabic\{(\w+)\}/g, (_, n) =>
              String(counters[n] ?? fail("Undefined counter " + n)),
            )
            .replace(/\\([a-zA-Z]+)\b/g, (m, n) => v.get(n) ?? m);
          if (t.length > 120000) fail("Expansion too large");
          if (t === old) return t;
        }
        fail("Recursive definition");
      }
      const unbrace = (t) =>
        t.startsWith("{") && closing(t) === t.length - 1
          ? t.slice(1, -1).trim()
          : t;
      function expand(text, v, depth = 0) {
        if (depth > 24) fail("Nesting limit");
        let r = new Reader(text),
          out = "";
        while (r.s) {
          tick();
          if (out.length > 200000) fail("Expansion limit");
          const m = r.eat(/^\\([a-zA-Z]+)/);
          if (!m) {
            out += r.eat(/^(?:[^\\]+|\\.)/s)?.[0] ?? fail("Invalid escape");
            continue;
          }
          let key = m[1];
          if (key === "def" || key === "newcommand") {
            let name =
              r.s[0] === "{" ? r.group().slice(1) : r.eat(/^\\([a-zA-Z]+)/)[1];
            let n = Number(r.opt() || 0),
              body = r.group();
            if (
              key === "def" &&
              !n &&
              !/\\(?:draw|fill|path|foreach|node|begin)\b/.test(body)
            )
              v.set(name, body);
            else macrosLocal.set(name, { n, body });
          } else if (macrosLocal.has(key)) {
            const { n, body } = macrosLocal.get(key);
            if (!(n >= 0 && n <= 9)) fail("Too many arguments");
            const args = Array.from({ length: n }, () => r.group());
            out += expand(
              body.replace(/#(\d)/g, (_, i) => args[i - 1]),
              new Map(v),
              depth + 1,
            );
          } else if (key === "foreach") {
            const names =
              r
                .eat(/^([\\a-zA-Z/ ]+?)\s+in\s*/)?.[1]
                ?.replace(/[\\ ]/g, "")
                .split("/") ?? fail("Bad foreach");
            const range = split(subst(r.group(), v), ",");
            const body = r.s.startsWith("{") ? r.group() : r.statement() + ";";
            const idx = range.indexOf("...");
            if (idx > 0) {
              let a = number(range[idx - 1]),
                b = number(range[idx + 1]),
                d =
                  idx > 1 ? a - number(range[idx - 2]) : Math.sign(b - a) || 1;
              range.splice(idx, 2);
              if (!d) fail("Zero step");
              for (let n = a + d; (n - b) * Math.sign(d) < 1e-7; n += d) {
                tick();
                range.push(String(+n.toFixed(9)));
              }
            }
            for (const item of range) {
              let nv = new Map(v),
                fields = split(item, "/");
              names.forEach((k, i) => nv.set(k, unbrace(fields[i] ?? "")));
              out += expand(body, nv, depth + 1) + " ";
              if (out.length > 200000) fail("Loop output too large");
            }
          } else if (key === "pgfmathtruncatemacro") {
            const n = r.group().slice(1);
            v.set(n, String(Math.trunc(number(subst(r.group(), v)))));
          } else if (key === "stepcounter") {
            const n = r.group();
            counters[n] = (counters[n] || 0) + 1;
          } else if (key === "xifinlist") {
            const a = subst(r.group(), v),
              list = subst(r.group(), v),
              yes = r.group(),
              no = r.group();
            out += expand(
              split(list, ",").includes(a) ? yes : no,
              v,
              depth + 1,
            );
          } else if (key === "ifnum") {
            const test = r.eat(/^(.+?)([>=<])(.+?)\\relax/);
            if (!test) fail("Bad conditional");
            let a = number(subst(test[1], v)),
              b = number(subst(test[3], v)),
              parts = r.eat(/^([\s\S]*?)\\fi\b/)[1].split("\\else");
            out += expand(
              parts[
                { "<": a < b, ">": a > b, "=": a === b }[test[2]] ? 0 : 1
              ] || "",
              v,
              depth + 1,
            );
          } else if (key === "arabic") out += String(counters[r.group()] ?? 0);
          else if (key === "space") out += " ";
          else if (v.has(key)) out += subst(v.get(key), v);
          else out += m[0] + (/^[a-zA-Z]/.test(r.s) ? " " : "");
        }
        return out;
      }
      const styles = new Map([
        ["sta", "line width=1pt,blue!75!black"],
        ["stb", "line width=1pt,teal!70!black"],
        ["seam", "dashed,gray"],
        ["hidden", "line width=1pt,dashed"],
      ]);
      const named = new Map(),
        paths = new Map(),
        stack = [];
      function options(raw, base = {}, depth = 0) {
        if (depth > 12) fail("Style cycle");
        let o = { ...base };
        for (let p of split(raw, ",")) {
          if (!p) continue;
          tick();
          let i = p.indexOf("="),
            k = (i < 0 ? p : p.slice(0, i)).trim(),
            v = i < 0 ? true : unbrace(p.slice(i + 1).trim());
          if (k.endsWith("/.style")) styles.set(k.slice(0, -7), v);
          else if (styles.has(k)) o = options(styles.get(k), o, depth + 1);
          else if (color(p)) o.color = color(p);
          else if (["draw", "fill", "color", "text"].includes(k))
            o[k] = v === true ? true : (color(v) ?? fail("Unknown color " + v));
          else if (k === "line width") o.width = unit(v);
          else if (/^(?:(very|ultra|semi) ?)?(thin|thick)$/.test(k))
            o.width =
              {
                "ultra thin": 0.3,
                thin: 0.7,
                semithick: 1.2,
                thick: 2,
                "very thick": 2.8,
                "ultra thick": 3.6,
              }[k] || 1;
          else if (/dashed|dotted/.test(p))
            o.dash =
              (p.includes("dotted") ? "1 " : "5 ") +
              (p.includes("densely") ? "2" : "4");
          else if (k === "dash pattern")
            o.dash = (v.match(/[\d.]+(?:pt|cm|mm)?/g) || [])
              .map((n) => unit(n))
              .join(" ");
          else if (
            /^(?:<-?>?|->|<->|[-<].*(?:stealth|Stealth|Latex|latex|>))/.test(p)
          )
            o.tip = p;
          else if (k === "transform canvas") o = options(v, o, depth + 1);
          else {
            o[k] = v;
          }
        }
        return o;
      }
      function transform(base, o) {
        let { x, y, sx, sy, rot } = base;
        if (o.x) sx = unit(o.x);
        if (o.y) sy = unit(o.y);
        if (o.shift) {
          const raw = o.shift.replace(/[(){}]/g, "");
          if (named.has(raw)) ({ x, y } = named.get(raw));
          else {
            let [a, b] = raw.split(",");
            x += unit(a, sx);
            y -= unit(b, sy);
          }
        }
        if (o.xshift) x += (unit(o.xshift) * sx) / 42;
        if (o.yshift) y -= (unit(o.yshift) * sy) / 42;
        sx *= number(o.scale ?? 1) * number(o.xscale ?? 1);
        sy *= number(o.scale ?? 1) * number(o.yscale ?? 1);
        rot += number(o.rotate ?? 0) * radians;
        return { x, y, sx, sy, rot };
      }
      function stripped(o) {
        let t = { ...o };
        for (let k of [
          "scale",
          "x",
          "y",
          "xscale",
          "yscale",
          "shift",
          "xshift",
          "yshift",
          "rotate",
        ])
          delete t[k];
        return t;
      }
      const xy = (x, y) => ({ x, y }),
        add = (a, b) => xy(a.x + b.x, a.y + b.y),
        mix = (a, b, t) => xy(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      const vec = (angle, r, ry = r) =>
        xy(r * Math.cos(angle * radians), -ry * Math.sin(angle * radians));
      function point(raw, t, relative) {
        let a = unbrace(raw.trim());
        if (named.has(a)) return named.get(a);
        const anchor = a.match(/^(.+)\.(east|west|north|south|center)$/);
        if (anchor && named.has(anchor[1])) {
          const p = named.get(anchor[1]),
            ang = { east: 0, west: 180, north: 90, south: -90 }[anchor[2]];
          return ang == null ? p : add(p, vec(ang, p.w / 2, p.h / 2));
        }
        const calc = a.match(
          /^\$\(([^()]+)\)\s*(?:!([\d.]+)!|(\+|-))\s*\(([^()]+)\)\$$/,
        );
        if (calc) {
          const p = point(calc[1], t);
          if (calc[2]) return mix(p, point(calc[4], t), number(calc[2]));
          const u = point(calc[4], t, xy(0, 0));
          return add(p, calc[3] === "+" ? u : xy(-u.x, -u.y));
        }
        let x, y;
        if (a.includes(":")) {
          const [angle, r] = a.split(":");
          ({ x, y } = vec(number(angle), unit(r, t.sx), unit(r, t.sy)));
        } else {
          const parts = split(a, ",");
          if (parts.length !== 2) fail("Unknown coordinate " + a);
          x = unit(parts[0], t.sx);
          y = -unit(parts[1], t.sy);
        }
        const u = Math.cos(t.rot),
          v = Math.sin(t.rot);
        return add(relative || t, xy(x * u + y * v, y * u - x * v));
      }
      function putNode(p, raw, text, name, base) {
        const o = options(raw, {
          color: base.color,
          width: base.width,
          font: base.font,
          ...options(styles.get("every node") || ""),
        });
        let pos =
          Object.keys(o).find((k) =>
            /^(above|below|left|right)( left| right)?$/.test(k),
          ) || "";
        let gap =
          pos && typeof o[pos] === "string" ? unit(o[pos].split(" ")[0]) : 0;
        let anchor = o.anchor || "";
        let dx =
          /right/.test(pos) || /west/.test(anchor)
            ? 1
            : /left/.test(pos) || /east/.test(anchor)
              ? -1
              : 0;
        let dy =
          /above/.test(pos) || /south/.test(anchor)
            ? -1
            : /below/.test(pos) || /north/.test(anchor)
              ? 1
              : 0;
        let size = String(o.font || "") + text;
        let tex = text
          .replace(
            /\\begin\{minipage\}.*?\\setlength\\topsep\{0pt\}|\\end\{minipage\}/gs,
            "",
          )
          .trim()
          .replace(/\\(?:Large|small|tiny|scriptsize|footnotesize)\b/g, "")
          .trim();
        if (tex.includes("$"))
          tex = tex
            .split("$")
            .map((v, i) =>
              i % 2 || !v.trim() || v.includes("\\") ? v : "\\text{" + v + "}",
            )
            .join("");
        else if (/^[a-zA-Z ]+$/.test(tex)) tex = "\\text{" + tex + "}";
        const scale = /\\tiny/.test(size)
          ? 0.58
          : /\\scriptsize/.test(size)
            ? 0.75
            : /\\small/.test(size)
              ? 0.88
              : /\\Large/.test(size)
                ? 1.25
                : 1;
        const l = tex ? label(tex) : null;
        const sep = unit(o["inner sep"] ?? "2pt");
        let w = Math.max(
            (l?.w || 0) * scale + 2 * sep,
            unit(o["minimum width"] || o["minimum size"] || 0),
          ),
          h = Math.max(
            (l?.h || 0) * scale + 2 * sep,
            unit(o["minimum height"] || o["minimum size"] || 0),
          );
        if (o.circle) w = h = Math.max(w, h);
        let x = p.x + dx * (w / 2 + gap),
          y = p.y + dy * (h / 2 + gap);
        if (o.draw || o.fill) {
          const attrs = {
            stroke: o.draw ? (o.draw === true ? o.color : o.draw) : "none",
            fill: o.fill ? (o.fill === true ? o.color : o.fill) : "none",
            "stroke-width": o.width,
          };
          if (o.circle) shape("circle", { cx: x, cy: y, r: w / 2, ...attrs });
          else
            shape("path", {
              d:
                "M" +
                (x - w / 2) +
                " " +
                (y - h / 2) +
                "h" +
                w +
                "v" +
                h +
                "h" +
                -w +
                "Z",
              ...attrs,
            });
        }
        if (l) {
          l.put(x, y);
          const el = labels.at(-1)[0];
          el.style.color = o.text || o.color;
          el.style.transform +=
            " scale(" + scale + ") rotate(" + -Number(o.rotate || 0) + "deg)";
        }
        bound(x, y, w, h);
        if (name) named.set(name, { x, y, w, h });
        if (o.label) {
          const i = o.label.indexOf(":"),
            ang = o.label.slice(0, i);
          putNode(
            add({ x, y }, vec(number(ang), 16)),
            "",
            o.label.slice(i + 1),
            null,
            base,
          );
        }
      }

      function intersect(spec) {
        let { of, by, sequence } = options(spec);
        let [A, B] = of
          .split(/\s+and\s+/)
          .map((k) => paths.get(k) ?? fail("Missing path " + k));
        const hits = [],
          cross = (a, b) => a.x * b.y - a.y * b.x,
          sub = (a, b) => xy(a.x - b.x, a.y - b.y);
        for (let i = 1; i < A.length; i++)
          for (let j = 1; j < B.length; j++) {
            tick();
            const a = A[i - 1],
              b = B[j - 1],
              u = sub(A[i], a),
              v = sub(B[j], b),
              z = cross(u, v);
            if (Math.abs(z) < 1e-8) continue;
            let p = cross(sub(b, a), v) / z,
              q = cross(sub(b, a), u) / z;
            if (Math.min(p, q) < -1e-6 || Math.max(p, q) > 1.000001) continue;
            let pt = mix(a, A[i], p);
            if (
              !hits.some((h) => Math.hypot(h.pt.x - pt.x, h.pt.y - pt.y) < 0.05)
            )
              hits.push({ pt, L: i - 1 + p, R: j - 1 + q });
          }
        for (const key of named.keys())
          if (key.startsWith("intersection-")) named.delete(key);
        hits.forEach(({ pt }, i) => {
          named.set("intersection-" + (i + 1), pt);
          if (by?.split(",")[i]) named.set(by.split(",")[i].trim(), pt);
        });
        if (sequence)
          return sequence.split("--").flatMap((s) => {
            const [, side, n, reverse] =
              s.trim().match(/^([LR])(\d+)(.*)$/) ||
              fail("Bad intersection sequence");
            let path = side === "L" ? A : B,
              a = [
                { pt: path[0], [side]: 0 },
                ...hits.slice().sort((x, y) => x[side] - y[side]),
                { pt: path.at(-1), [side]: path.length - 1 },
              ];
            const l = a[n - 1],
              r = a[n];
            if (!r) fail("Missing intersection segment " + s);
            let seg = [
              l.pt,
              ...path.slice(Math.floor(l[side]) + 1, Math.ceil(r[side])),
              r.pt,
            ];
            return reverse ? seg.reverse() : seg;
          });
      }
      const initial = options(subst(opts, vars), {
        color: "currentColor",
        width: 1.2,
      });
      let tr = transform({ x: 0, y: 0, sx: 42, sy: 42, rot: 0 }, initial),
        defaults = stripped(initial);
      const pt = (a) => a.x + " " + a.y;
      function command(kind, body) {
        const r = new Reader(body),
          first = r.opt(),
          o = options(first, defaults),
          t = transform(tr, o),
          paint = o.color;
        const coord = (base) => point(r.group("("), t, base);
        if (o["name intersections"]) intersect(o["name intersections"]);
        if (kind === "coordinate") {
          const name = r.group("(");
          r.eat(/^at\b/);
          named.set(name, coord());
          return;
        }
        if (kind === "node") {
          const name = r.s[0] === "(" ? r.group("(") : null,
            p = r.eat(/^at\b/) ? coord() : t;
          const more = r.opt();
          putNode(p, first + "," + more, r.group(), name, defaults);
          return;
        }
        let d = "",
          p,
          start,
          samples = [],
          last = [],
          positions = [],
          pending = [],
          lastCenter;
        function move(a) {
          d += "M" + pt(a);
          p = start = a;
          samples.push(a);
          last = [a];
          lastCenter = null;
        }
        function seg(points, path) {
          last = [p, ...points];
          samples.push(...points);
          p = points.at(-1);
          d += path || points.map((q) => "L" + pt(q)).join("");
          lastCenter = null;
          for (const n of pending) positions.push({ ...n, points: last });
          pending = [];
        }
        function cubic(b, c, e) {
          let a = p,
            arr = [];
          for (let i = 1; i <= 40; i++) {
            let f = i / 40;
            arr.push(
              mix(
                mix(mix(a, b, f), mix(b, c, f), f),
                mix(mix(b, c, f), mix(c, e, f), f),
                f,
              ),
            );
          }
          seg(arr, "C" + pt(b) + " " + pt(c) + " " + pt(e));
        }
        function readNode(mid) {
          let raw = r.opt(),
            name = r.s[0] === "(" ? r.group("(") : null;
          let fixed = r.eat(/^at\b/) ? coord() : null;
          raw += "," + r.opt();
          const text = r.group(),
            a = options(raw);
          const pos = number(
            a.pos ??
              (a.midway || mid
                ? 0.5
                : a["near start"]
                  ? 0.25
                  : a["near end"]
                    ? 0.75
                    : 1),
          );
          const n = { text, name, raw, pos };
          if (mid && !fixed) pending.push(n);
          else
            positions.push({
              ...n,
              points: fixed ? [fixed] : lastCenter ? [lastCenter] : last,
            });
        }
        function arrow(at, prev) {
          const a = Math.atan2(at.y - prev.y, at.x - prev.x) / radians;
          shape("path", {
            d:
              "M" +
              pt(add(at, vec(-a + 154, 8))) +
              "L" +
              pt(at) +
              "L" +
              pt(add(at, vec(-a - 154, 8))),
            stroke: paint,
            fill: "none",
            "stroke-width": o.width,
          });
        }
        function plot() {
          const spec = options(r.opt(), o),
            variable = spec.variable || "\\x",
            arr = [];
          if (r.eat(/^coordinates\b/)) {
            let list = new Reader(r.group());
            while (list.s) arr.push(point(list.group("("), t));
          } else {
            const pair = r.group("("),
              [a, b] = spec.domain.split(":").map(number),
              n = Math.min(500, Math.max(2, number(spec.samples || 81)));
            for (let i = 0; i < n; i++) {
              tick();
              let x = a + ((b - a) * i) / (n - 1);
              if (i === n - 1) x = b - (b - a) * 1e-7;
              arr.push(
                point(pair.replaceAll(variable, "(" + x.toFixed(10) + ")"), t),
              );
            }
          }
          if (!p) move(arr.shift());
          seg(arr);
        }
        if (o["intersection segments"]) {
          const arr = intersect(o["intersection segments"]);
          move(arr.shift());
          seg(arr);
        }
        while (r.s) {
          tick();
          if (r.eat(/^node\b/)) {
            readNode(false);
            continue;
          }
          if (r.eat(/^plot\b/)) {
            plot();
            continue;
          }
          if (r.eat(/^coordinate\b/)) {
            named.set(r.group("("), p);
            continue;
          }
          if (r.s[0] === "(") {
            move(coord());
            continue;
          }
          if (r.s[0] === "{") {
            r.s = r.group() + " " + r.s;
            continue;
          }
          if (r.eat(/^grid\b/)) {
            const a = p,
              b = coord();
            for (
              let x = Math.min(a.x, b.x);
              x <= Math.max(a.x, b.x) + 0.01;
              x += Math.abs(t.sx)
            ) {
              tick();
              move(xy(x, a.y));
              seg([xy(x, b.y)]);
            }
            for (
              let y = Math.min(a.y, b.y);
              y <= Math.max(a.y, b.y) + 0.01;
              y += Math.abs(t.sy)
            ) {
              tick();
              move(xy(a.x, y));
              seg([xy(b.x, y)]);
            }
            continue;
          }
          if (r.eat(/^rectangle\b/)) {
            const b = coord();
            seg([xy(b.x, p.y), b, xy(p.x, b.y), p]);
            d += "Z";
            continue;
          }
          if (r.eat(/^cycle\b/)) {
            seg([start], "Z");
            continue;
          }
          if (r.eat(/^arc\b/)) {
            let a, b, rx, ry;
            if (r.s[0] === "[") {
              const z = options(r.opt());
              a = number(z["start angle"]);
              b = number(z["end angle"]);
              rx = z["x radius"] || z.radius;
              ry = z["y radius"] || z.radius;
            } else {
              let [f, g, h] = r.group("(").split(":");
              a = number(f);
              b = number(g);
              [rx, ry] = h.split(/\s+and\s+/);
            }
            const x = unit(rx, t.sx),
              y = unit(ry || rx, t.sy),
              center = add(p, vec(a, -x, -y)),
              n = Math.min(240, Math.ceil(Math.abs(b - a) / 3) + 1);
            seg(
              Array.from({ length: n }, (_, j) =>
                add(center, vec(a + ((b - a) * (j + 1)) / n, x, y)),
              ),
            );
            continue;
          }
          if (r.eat(/^(circle|ellipse)\b/)) {
            let rx, ry;
            if (r.s[0] === "[") {
              const z = options(r.opt());
              rx = z["x radius"] || z.radius;
              ry = z["y radius"] || z.radius;
            } else [rx, ry] = r.group("(").split(/\s+and\s+/);
            const x = Math.abs(unit(rx, t.sx)),
              y = Math.abs(unit(ry || rx, t.sy)),
              center = p;
            if (
              !ry &&
              x === y &&
              !samples.slice(1).length &&
              !o["name path"] &&
              !o["even odd rule"] &&
              (!r.s || r.s.startsWith("node")) &&
              kind !== "clip"
            ) {
              const attrs = attrsForPath();
              shape("circle", { cx: p.x, cy: p.y, r: x, ...attrs });
              bound(p.x, p.y, 2 * x, 2 * x);
              d = "";
              lastCenter = center;
              continue;
            }
            if (last.length === 1) {
              samples.pop();
              d = d.slice(0, -("M" + pt(center)).length);
            }
            move(add(center, vec(0, x, y)));
            seg(
              Array.from({ length: 144 }, (_, j) =>
                add(center, vec(2.5 * (j + 1), x, y)),
              ),
            );
            d += "Z";
            p = lastCenter = center;
            continue;
          }
          if (r.eat(/^\.\.\s*controls\b/)) {
            const b = coord(r.eat(/^\+\+?/) ? p : null);
            let rel = false,
              c;
            if (r.eat(/^and\b/)) {
              rel = !!r.eat(/^\+\+?/);
              let raw = r.group("(");
              c = raw;
            }
            if (!r.eat(/^\.\./)) fail("Expected .. after controls");
            while (r.eat(/^node\b/)) readNode(true);
            const e = r.eat(/^cycle\b/)
              ? start
              : coord(r.eat(/^\+\+?/) ? p : null);
            if (c) cubic(b, point(c, t, rel ? e : null), e);
            else cubic(mix(p, b, 2 / 3), mix(e, b, 2 / 3), e);
            continue;
          }
          const op = r.eat(/^(--|to\b|edge\b)/);
          if (op) {
            const z = options(r.opt());
            while (r.eat(/^node\b/)) readNode(true);
            if (r.eat(/^plot\b/)) {
              plot();
              continue;
            }
            if (r.eat(/^cycle\b/)) {
              seg([start], "Z");
              continue;
            }
            const b = coord(r.eat(/^\+\+?/) ? p : null),
              dist = Math.hypot(b.x - p.x, b.y - p.y),
              a = Math.atan2(p.y - b.y, b.x - p.x) / radians;
            if ((p.w || b.w) && !z.out && !z.in) {
              const trim = (q, u) =>
                q.w
                  ? add(
                      q,
                      vec(
                        u,
                        Math.min(
                          (q.w / 2 + 2) / Math.abs(Math.cos(u * radians)),
                          (q.h / 2 + 2) / Math.abs(Math.sin(u * radians)),
                        ),
                      ),
                    )
                  : q;
              const end = trim(b, a + 180);
              move(trim(p, a));
              seg([end]);
              p = b;
              continue;
            }
            if (
              z.out != null ||
              z.in != null ||
              z["bend left"] ||
              z["bend right"]
            ) {
              let bend = z["bend left"] || z["bend right"] || 0;
              bend =
                (bend === true ? 30 : number(bend)) *
                (z["bend right"] ? -1 : 1);
              const len = dist * 0.3915 * number(z.looseness || 1);
              cubic(
                add(p, vec(number(z.out ?? a + bend), len)),
                add(b, vec(number(z.in ?? a + 180 - bend), len)),
                b,
              );
            } else if (o.decorate && o.decoration?.includes("brace")) {
              const dir = o.decoration.includes("mirror") ? -1 : 1,
                A = p,
                V = vec(
                  a + 90,
                  dir *
                    unit(
                      o.decoration.match(/amplitude=([^,}]+)/)?.[1] || "5pt",
                    ),
                ),
                q = (f, h) => add(mix(A, b, f), xy(V.x * h, V.y * h));
              cubic(q(0.015, 0.5), q(0.025, 0.5), q(0.05, 0.5));
              seg([q(0.45, 0.5)]);
              cubic(q(0.475, 0.5), q(0.49, 0.5), q(0.5, 1));
              cubic(q(0.51, 0.5), q(0.525, 0.5), q(0.55, 0.5));
              seg([q(0.95, 0.5)]);
              cubic(q(0.975, 0.5), q(0.985, 0.5), b);
              last = [A, b];
            } else seg([b]);
            continue;
          }
          fail("Unsupported path: " + r.s.slice(0, 65));
        }
        function attrsForPath() {
          let stroke = o.draw ?? ["draw", "filldraw"].includes(kind),
            fill = o.fill ?? ["fill", "filldraw"].includes(kind);
          return {
            stroke: stroke === true ? paint : stroke || "none",
            fill: fill === true ? paint : fill || "none",
            "stroke-width": o.width,
            "stroke-dasharray": o.dash || "none",
            "fill-rule": o["even odd rule"] ? "evenodd" : "nonzero",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-opacity": o["draw opacity"] ?? 1,
            "fill-opacity": o["fill opacity"] ?? 1,
            opacity: o.opacity ?? 1,
            ...(defaults.clipID
              ? { "clip-path": "url(#" + defaults.clipID + ")" }
              : {}),
          };
        }
        if (o["name path"]) paths.set(o["name path"], samples);
        if (!defaults.clipID)
          for (const q of samples) bound(q.x, q.y, o.width, o.width);
        if (kind === "clip") {
          const id = "diagramClip" + ++nextClip,
            clip = shape("clipPath", { id });
          clip.append(shape("path", { d }));
          defaults.clipID = id;
        } else if (d && samples.length > 1) {
          const path = shape("path", { d, ...attrsForPath() });
          if (o["on background layer"]) svg.prepend(path);
          if (o.tip && o.tip !== "-") {
            if (o.tip.startsWith("<")) arrow(samples[0], samples[1]);
            if (!o.tip.endsWith("-")) arrow(samples.at(-1), samples.at(-2));
          }
        }
        for (const n of positions) {
          let z = n.pos * (n.points.length - 1),
            i = Math.floor(z),
            q = mix(n.points[i], n.points[i + 1] || n.points[i], z - i);
          putNode(q, n.raw, n.text, n.name, o);
        }
      }
      s = s.replace(/\{(-?sqrt\([^{}]+)\}/g, (all, e) => {
        if (e.split("(").length === e.split(")").length + 1) {
          templates.push("Recovered a missing closing parenthesis in sqrt");
          return "{" + e + ")}";
        }
        return all;
      });
      let program = expand(unbrace(s), vars);
      const r = new Reader(program);
      while (r.s) {
        tick();
        if (r.eat(/^;+/)) continue;
        if (r.eat(/^\\begin\s*\{scope\}/)) {
          stack.push([tr, defaults]);
          let o = options(r.opt(), defaults);
          tr = transform(tr, o);
          defaults = stripped(o);
          continue;
        }
        if (r.eat(/^\\end\s*\{scope\}/)) {
          [tr, defaults] = stack.pop() ?? fail("Unexpected scope end");
          continue;
        }
        if (r.eat(/^\\tikzset\b/)) {
          options(r.group());
          continue;
        }
        const k = r.eat(/^\\(draw|filldraw|fill|clip|coordinate|node|path)\b/);
        if (!k && r.eat(/^[A-Za-z][a-zA-Z\s,()0-9-]*\s*(?=\\)/)) {
          if (!templates.includes("Skipped plain-text annotations"))
            templates.push("Skipped plain-text annotations");
          continue;
        }
        if (!k) fail("Unsupported command: " + r.s.slice(0, 48));
        command(k[1], r.statement());
      }
      if (stack.length) fail("Unclosed scope");
      if (templates.length) {
        host.dataset.preview = templates.join("; ");
        const note = document.createElement("small");
        note.textContent = host.dataset.preview;
        host.append(note);
      }
    }

    const padding = inline ? 4 : 14;
    const w = right - left + 2 * padding,
      h = bottom - top + 2 * padding;
    if (!(w > 0 && h > 0 && w < 20000 && h < 20000))
      fail("Invalid diagram size");
    stage.style.width = w + "px";
    stage.style.height = h + "px";
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    svg.setAttribute("viewBox", [left - padding, top - padding, w, h].join(" "));
    for (const [el, x, y] of labels) {
      el.style.left = x - left + padding + "px";
      el.style.top = y - top + padding + "px";
    }
  }
  function renderDiagram(code, kind, box, options) {
    try {
      draw(code, kind, box, options);
      return true;
    } catch (error) {
      box.textContent = "Diagram: " + error.message;
      box.style.color = "indianred";
      return false;
    }
  }
  function scan(root = document) {
    const katex = window.katex || initialKaTeX;
    const pageMacros = {};
    const elements = root.querySelectorAll("span[data-tikz-diagram], span.tikzjs-formula, pre > code");
    for (const el of elements) {
      if (el.dataset.tikzDiagram) {
        const kind = el.dataset.tikzDiagram;
        delete el.dataset.tikzDiagram;
        renderDiagram(el.textContent, kind, el, { inline: el.dataset.display === "false", pageMacros });
        continue;
      }
      if (el.classList.contains("tikzjs-formula")) {
        const source = el.dataset.katikzSource;
        delete el.dataset.katikzSource;
        el.classList.remove("tikzjs-formula");
        try {
          katex.render(el.textContent, el, {
            displayMode: el.dataset.display === "true",
            throwOnError: source !== undefined,
            trust: false,
            maxSize: 20,
            maxExpand: 500,
            macros: pageMacros,
          });
        } catch (error) {
          if (source === undefined || !(error instanceof katex.ParseError)) throw error;
          el.replaceWith(document.createTextNode(source));
        }
        continue;
      }
      const pre = el.parentElement;
      const kind = [...el.classList, ...pre.classList]
        .map((x) => x.replace(/^(language-|lang-)/, ""))
        .find((x) => /^(tikzcd|tikz|tikzpicture|tikz-picture)$/.test(x));
      if (!kind) continue;
      diagramErrors.get(pre)?.remove();
      diagramErrors.delete(pre);
      const box = document.createElement("div");
      box.className = "math-diagram";
      if (pre.dataset.line) {
        box.classList.add("code-line");
        box.dataset.line = pre.dataset.line;
      }
      pre.before(box);
      if (renderDiagram(el.textContent, kind, box, { pageMacros })) pre.remove();
      else diagramErrors.set(pre, box);
    }
  }
  window.KaTikZ =
    window.TikZ =
    window.MathDiagrams =
      {
        scan,
        render: draw,
        renderMarkdown(source, root) {
          const md = window
            .markdownit({ html: false })
            .use(window.tikzMarkdown);
          root.innerHTML = md.render(source);
          scan(root);
        },
      };
})();

;
(() => {
  const run = () => window.KaTikZ.scan();
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
  window.addEventListener("vscode.markdown.updateContent", run);
})();
