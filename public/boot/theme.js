(function () {
  try {
    var stored = localStorage.getItem("kiyo-settings");
    if (!stored) return;
    var parsed = JSON.parse(stored);
    var s = parsed && parsed.state ? parsed.state : parsed;
    if (s && (s.theme === "dark" || s.theme === "light")) {
      var html = document.documentElement;
      html.classList.remove("light", "dark");
      html.classList.add(s.theme);
    }
  } catch (e) {
    return;
  }
})();
