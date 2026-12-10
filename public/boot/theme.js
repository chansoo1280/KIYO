(function () {
  function storedTheme() {
    try {
      var stored = localStorage.getItem("kiyo-settings");
      var parsed = stored ? JSON.parse(stored) : null;
      var s = parsed && parsed.state ? parsed.state : parsed;
      return s && (s.theme === "dark" || s.theme === "light") ? s.theme : null;
    } catch (e) {
      return null;
    }
  }
  var systemDark =
    window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  var theme = storedTheme() || (systemDark ? "dark" : "light");
  var html = document.documentElement;
  html.classList.remove("light", "dark");
  html.classList.add(theme);
})();
