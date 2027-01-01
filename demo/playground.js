(() => {
  const el=id=>document.getElementById(id);
  const source=el('source'),output=el('output');
  let timer;
  const isHTML = output.tagName === 'IFRAME';
  const sample = source.defaultValue;
  const exampleName = isHTML ? 'example.html' : 'example.md';
  let filename = exampleName;
  let revision = 0;
  function render(){
    if (isHTML) {
      output.srcdoc = source.value;
      return;
    }
    const scroll=output.scrollTop;
    try{
      KaTikZ.renderMarkdown(source.value,output);
      const boxes=output.querySelectorAll('.math-diagram');
      const n=[...boxes].filter(b=>b.querySelector('svg')).length;
      el('status').textContent=n+' / '+boxes.length+' diagrams';
      output.scrollTop=scroll;
    }catch(error){el('status').textContent=error.message}
  }
  function load(text, name){
    if(source.value&&source.value!==sample&&!confirm('Replace the current source? Save a copy first if you need it.'))return;
    clearTimeout(timer);
    filename = name;
    source.value = text;
    render();
    source.scrollTop = output.scrollTop = 0;
  }
  source.oninput = () => {
    revision++;
    clearTimeout(timer);
    timer = setTimeout(render, 250);
  };
  el('pick').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const request = ++revision;
    try {
      const text = await file.text();
      if (request === revision) load(text, file.name);
    } catch {
      if (request === revision) el('status').textContent = 'Could not read ' + file.name;
    }
  };
  function reset() {
    revision++;
    load(sample, exampleName);
  }
  el('reset').onclick = reset;
  el('save').onclick=()=>{
    const a=document.createElement('a');
    a.download=filename;a.href=URL.createObjectURL(new Blob([source.value],{type:isHTML ? 'text/html' : 'text/markdown'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  reset();
  if (!isHTML) document.fonts.ready.then(render);
})();
