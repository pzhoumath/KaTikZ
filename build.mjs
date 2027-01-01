import {readFileSync,writeFileSync,mkdirSync,cpSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const write=(p,s)=>writeFileSync(p,s);
const k='node_modules/katex/dist/';
const md=read('node_modules/markdown-it/dist/browser/markdown-it.umd.min.js');
const katex=read(k+'katex.min.js');
const css=read(k+'katex.min.css').replace(/src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g,
  (_,p)=>'src:url(data:font/woff2;base64,'+readFileSync(k+p).toString('base64')+') format("woff2")');
const notices=['katex','markdown-it'].map(name=>name+'\n'+read('node_modules/'+name+'/LICENSE')).join('\n');
write('THIRD-PARTY-NOTICES.txt', notices.trimEnd()+'\n');
const join=(...parts)=>parts.join('\n;\n');
const renderer=read('src/renderer.js');
const scan=read('src/scan.js');
const js=join(read('src/markdown.js'),renderer,scan);
mkdirSync('dist',{recursive:true});
write('dist/katikz-md.js',js);
write('dist/markdown-libraries.js',join('/*!\n'+notices+'*/',md,katex));
write('dist/katex.css',css);
write('dist/katikz.js',join(
  '/*! Bundled KaTeX\n'+read('node_modules/katex/LICENSE')+'*/\n'+
    'if (!window.katex) {\n'+katex+'\n}',
  renderer,
  read('src/auto.js').replace('/*KATEX_CSS*/ ""',()=>JSON.stringify(css))
));
const template = read('demo/template.html');
const htmlExample = read('demo/auto.html').replace('../dist/katikz.js', 'https://pzhoumath.github.io/KaTikZ/dist/katikz.js');
const sample = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
write('index.html', template
  .replaceAll('/*MODE*/', 'HTML')
  .replaceAll('/*EXT*/', 'html')
  .replace('/*ACCEPT*/', '.html,.htm')
  .replace('id="html"', 'id="html" aria-current="page"')
  .replace('<!--LIBRARIES-->', '')
  .replace('<!--OUTPUT-->', '<iframe id="output" title="Rendered webpage" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>')
  .replace('<!--EXAMPLE-->', () => sample(htmlExample)));
write('md.html',template
  .replaceAll('/*MODE*/', 'Markdown')
  .replaceAll('/*EXT*/', 'md')
  .replace('/*ACCEPT*/', '.md,.markdown,.txt')
  .replace('<!--OUTPUT-->', '<article id="output"></article>')
  .replace('id="md"', 'id="md" aria-current="page"')
  .replace('<!--LIBRARIES-->', `<link rel="stylesheet" href="dist/katex.css">
<script defer src="dist/markdown-libraries.js"></script>
<script defer src="dist/katikz-md.js"></script>`)
  .replace('<!--EXAMPLE-->',()=>sample(read('demo/example.md'))));
cpSync('vscode','dist/vscode',{recursive:true});
cpSync('src/markdown.js','dist/vscode/markdown.js');
cpSync(k+'fonts','dist/vscode/fonts',{recursive:true});
cpSync(k+'katex.min.css','dist/vscode/katex.min.css');
cpSync('node_modules/katex/LICENSE','dist/vscode/LICENSE-katex');
write('dist/vscode/preview.js',join(katex,renderer,scan));
