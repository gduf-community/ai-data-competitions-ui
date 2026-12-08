(function () {
  "use strict";

  var links = document.querySelectorAll("[data-read-download]");
  var status = document.querySelector("[data-read-download-status]");
  if (!links.length || !status || typeof window.fetch !== "function") return;

  function setState(state, text) {
    status.setAttribute("data-download-state", state);
    status.textContent = text || "";
  }

  Array.prototype.forEach.call(links, function (link) {
    link.addEventListener("click", function (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var href = link.getAttribute("href");
      if (!href || href.charAt(0) !== "/") return;

      event.preventDefault();
      setState("pending", "正在准备下载…");

      // HEAD keeps the feedback path without buffering the whole file in
      // browser memory. The actual download is handled by the browser.
      window
        .fetch(href, { method: "HEAD", credentials: "same-origin" })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          var anchor = document.createElement("a");
          anchor.href = href;
          anchor.download = link.textContent || "attachment";
          anchor.rel = "noopener";
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          setState("success", "下载已开始。");
        })
        .catch(function () {
          setState("failed", "下载失败，请重试或返回标准页面。");
        });
    });
  });
})();
