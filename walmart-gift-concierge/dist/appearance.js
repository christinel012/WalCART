(() => {
  const key = "giftConciergeAppearance";
  const accents = new Set(["yellow", "cyan", "green", "coral"]);
  const root = document.documentElement;
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(key)) || {};
  } catch { /* Keep the default appearance when browser storage is unavailable. */ }

  root.dataset.efTheme = stored.theme === "dark" ? "dark" : "light";
  root.dataset.efAccent = accents.has(stored.accent) ? stored.accent : "yellow";

  function rememberAppearance() {
    try {
      localStorage.setItem(key, JSON.stringify({
        theme: root.dataset.efTheme, accent: root.dataset.efAccent
      }));
    } catch { /* The current page still reflects the selected appearance. */ }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector("#toggle-theme");
    const label = document.querySelector("#theme-label");
    const palette = document.querySelector("#accent-panel");
    const applyThemeLabel = () => {
      const dark = root.dataset.efTheme === "dark";
      label.textContent = dark ? "Dark" : "Light";
      button.title = "Switch to " + (dark ? "light" : "dark") + " theme";
      button.setAttribute("aria-label", label.textContent + " theme. " + button.title);
    };
    applyThemeLabel();
    palette.querySelector('input[value="' + root.dataset.efAccent + '"]').checked = true;

    button.addEventListener("click", () => {
      root.dataset.efTheme = root.dataset.efTheme === "dark" ? "light" : "dark";
      applyThemeLabel();
      rememberAppearance();
    });
    palette.addEventListener("change", event => {
      const choice = event.target.value;
      if (!accents.has(choice)) return;
      root.dataset.efAccent = choice;
      rememberAppearance();
    });
  }, { once: true });
})();
