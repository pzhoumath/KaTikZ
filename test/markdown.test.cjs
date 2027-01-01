const { test } = require('node:test');
const assert = require('node:assert/strict');
const md = require('markdown-it')().use(require('../src/markdown.js'));
const diagram = String.raw`\begin{tikzcd}
X' \arrow[r,"g'"] & X \\
Y' \arrow[r,"g"'] & Y
\end{tikzcd}`;
for (const [start,end] of [['$$','$$'],['\\[','\\]'],['',''],['~~~tikzcd','~~~']]) {
  test('preserve diagram in '+(start||'bare environment'),()=>{
    const html=md.render(['Text',start,diagram,end,'Text'].join('\n'));
    assert.match(html,/language-tikzcd/);
    assert.ok(html.includes(md.utils.escapeHtml(diagram)));
  });
}
test('math labels do not escape from a picture',()=>{
  const html=md.render('$$\n\\begin{tikzpicture}\n\\node at (0,0) {$x_1$};\n\\end{tikzpicture}\n$$');
  assert.match(html,/language-tikzpicture/);
  assert.doesNotMatch(html,/tikzjs-formula/);
});
test('display and inline math',()=>{
  const html=md.render('A $x$ and \\(y\\)\n\n$$a+b$$\n\n\\[c+d\\]');
  assert.equal((html.match(/data-display="true"/g)||[]).length,2);
  assert.equal((html.match(/data-display="false"/g)||[]).length,2);
});
for (const [start, end] of [['$', '$'], ['\\(', '\\)']]) {
  test('preserve inline TikZ and its math label in '+start,()=>{
    const picture = String.raw`\tikz{\node at (0,0) {$x_1$};}`;
    const html = md.render('Before '+start+picture+end+' after.');
    assert.equal(html, '<p>Before <span class="math-diagram" data-tikz-diagram="tikzpicture" data-display="false">'+md.utils.escapeHtml(picture)+'</span> after.</p>\n');
  });
}
test('literal code examples are unchanged',()=>{
  assert.doesNotMatch(md.render('~~~latex\n'+diagram+'\n~~~\n\n'+String.fromCharCode(96)+'$x$'+String.fromCharCode(96)),/language-tikzcd|tikzjs-formula/);
});
