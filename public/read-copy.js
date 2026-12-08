(function () {
  "use strict";

  var root = document.querySelector("[data-read-copy]");
  if (!root) return;
  var button = root.querySelector("[data-copy-read-link]");
  var status = root.querySelector("[data-copy-read-status]");
  var url = root.querySelector("[data-read-url]");
  if (!button || !status || !url) return;

  function setState(state, text) {
    root.setAttribute("data-copy-state", state);
    status.textContent = text || "";
  }

  function selectUrl() {
    try {
      var range = document.createRange();
      range.selectNodeContents(url);
      var selection = window.getSelection();
      if (!selection) return false;
      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    } catch (error) {
      void error;
      return false;
    }
  }

  function failureText(prefix) {
    return selectUrl()
      ? prefix + "已选中链接，可手动复制。"
      : prefix + "请手动选择链接。";
  }

  function failed(error) {
    var denied =
      error &&
      (error.name === "NotAllowedError" || error.name === "SecurityError");
    setState(
      denied ? "denied" : "failed",
      failureText(denied ? "复制被浏览器拒绝，" : "复制失败，")
    );
  }

  var clipboard = null;
  try {
    clipboard = navigator.clipboard;
  } catch (error) {
    clipboard = null;
    void error;
  }

  if (!clipboard || typeof clipboard.writeText !== "function") {
    setState("unsupported", "当前浏览器不支持自动复制，请手动选择链接。");
    return;
  }

  button.hidden = false;
  setState("ready", "");
  button.addEventListener("click", function () {
    var settled = false;
    var timeoutId = null;

    function finish(callback) {
      if (settled) return;
      settled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      button.disabled = false;
      callback();
    }

    button.disabled = true;
    setState("pending", "正在复制…");

    try {
      var copying = clipboard.writeText(window.location.href);
      if (!copying || typeof copying.then !== "function") {
        finish(function () {
          failed(new Error("Clipboard did not return a Promise"));
        });
        return;
      }

      timeoutId = window.setTimeout(function () {
        finish(function () {
          failed(new Error("Clipboard write timed out"));
        });
      }, 5000);

      copying.then(
        function () {
          finish(function () {
            setState("success", "已复制本页链接。");
          });
        },
        function (error) {
          finish(function () {
            failed(error);
          });
        }
      );
    } catch (error) {
      finish(function () {
        failed(error);
      });
    }
  });
})();
