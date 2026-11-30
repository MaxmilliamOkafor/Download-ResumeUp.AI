// WorkingNomads cancels every click at window level, which made the ResumeUp panel's buttons dead.
// Deliver clicks made inside the panel straight to the panel, where the page cannot see them.
window.addEventListener("click", e => {
  if (!e.isTrusted) return;
  const path = e.composedPath();
  if (!path.some(n => n.nodeName === "PLASMO-CSUI")) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  path[0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: false, clientX: e.clientX, clientY: e.clientY, button: e.button }));
}, true);
