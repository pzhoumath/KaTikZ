(() => {
  const run = () => window.KaTikZ.scan();
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
  window.addEventListener("vscode.markdown.updateContent", run);
})();
