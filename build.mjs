import {readFileSync,writeFileSync,mkdirSync,cpSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const write=(p,s)=>writeFileSync(p,s);
const k='node_modules/katex/dist/';
const md=read('node_modules/markdown-it/dist/browser/markdown-it.umd.min.js');
const katex=read(k+'katex.min.js');
const css=read(k+'katex.min.css').replace(/src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g,
  (_,p)=>'src:url(data:font/woff2;base64,'+readFileSync(k+p).toString('base64')+') format("woff2")');
const notices=['katex','markdown-it'].map(name=>name+'\n'+read('node_modules/'+name+'/LICENSE')).join('\n');
const join=(...parts)=>parts.join('\n;\n');
const renderer=read('src/renderer.js');
const scan=read('src/scan.js');
const js=join(read('src/markdown.js'),renderer,scan);
mkdirSync('dist',{recursive:true});
write('dist/katikz.js',js);
write('dist/katikz-auto.js',join(
  '/*! Bundled KaTeX\n'+read('node_modules/katex/LICENSE')+'*/\n'+
    'if (!window.katex) {\n'+katex+'\n}',
  renderer,
  read('src/auto.js').replace('/*KATEX_CSS*/ ""',()=>JSON.stringify(css))
));
write('index.html',read('demo/template.html')
  .replace('/*FONTS*/',()=>css)
  .replace('/*LIBRARIES*/',()=>join(md,katex,js).replace(/<\/script/gi,'<\\/script'))
  .replace('/*EXAMPLE*/',()=>JSON.stringify(read('demo/example.md')).replaceAll('<','\\u003c'))
  .replace('/*NOTICES*/',()=>notices.replaceAll('&','&amp;').replaceAll('<','&lt;')));
cpSync('vscode','dist/vscode',{recursive:true});
cpSync('src/markdown.js','dist/vscode/markdown.js');
cpSync(k+'fonts','dist/vscode/fonts',{recursive:true});
cpSync(k+'katex.min.css','dist/vscode/katex.min.css');
cpSync('node_modules/katex/LICENSE','dist/vscode/LICENSE-katex');
write('dist/vscode/preview.js',join(katex,renderer,scan));
