(function () {
  var checkSplash = function () {
    var splash = document.getElementById("splash");
    var root = document.getElementById("root");
    if (splash && root && root.firstChild) {
      splash.remove();
    } else if (splash) {
      setTimeout(checkSplash, 50);
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", checkSplash);
  } else {
    checkSplash();
  }
})();
