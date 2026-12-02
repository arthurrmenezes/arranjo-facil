// Aplica o tema antes de desenhar a página (evita piscar claro). Padrão: escuro.
// Fica em arquivo separado para a política de segurança (CSP) não precisar liberar scripts embutidos.
(function () {
  try {
    var t = localStorage.getItem("theme") || "dark";
    if (t === "system") t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    if (t === "dark") document.documentElement.classList.add("dark");
    else { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", "#fafaf9"); }
  } catch (e) { document.documentElement.classList.add("dark"); }
})();
