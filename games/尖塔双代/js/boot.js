/* ================= 尖塔双代 · 启动 ================= */
/* 启动流程增加容错：
   1) 若某个基础脚本（data / engine / ui）在弱网、冷缓存下没加载成功，
      这里自动带防缓存参数重新拉取一次，而不是直接把页面变成一句报错；
   2) 仍然失败时，展示真正的错误来源（哪个脚本失败 / 哪一句抛了什么），
      而不是只显示 "SPIRE_UI is not defined"；
   3) 提供「重试」按钮，不必手动刷新。 */
(function () {
  "use strict";

  var MODULES = [
    { id: "s-data", name: "data.js", globals: ["SPIRE_DATA"] },
    { id: "s-engine", name: "engine.js", globals: ["SPIRE_ENGINE", "SPIRE_ENGINE_CARDS"] },
    { id: "s-ui", name: "ui.js", globals: ["SPIRE_UI"] }
  ];

  var diag = window.__spireDiag || (window.__spireDiag = { failed: [], errors: [] });
  var repaired = false;

  function has(g) {
    try { return typeof window[g] !== "undefined" && window[g] !== null; } catch (e) { return false; }
  }

  function missing() {
    return MODULES.filter(function (m) {
      return m.globals.some(function (g) { return !has(g); });
    });
  }

  function loadScript(url, ok, fail) {
    var s = document.createElement("script");
    s.src = url;
    s.async = false;
    s.onload = ok;
    s.onerror = function () { fail(); };
    document.body.appendChild(s);
  }

  /* 重新拉取未生效的脚本：加 r= 时间戳，绕开手机端旧缓存 */
  function refetch(mod, done) {
    var tag = document.getElementById(mod.id);
    var src = tag && tag.getAttribute("src");
    if (!src) { diag.failed.push(mod.name + "（无外链地址，可能已内联）"); done(); return; }
    var url = src.replace(/([?&])r=\d+/g, "$1").replace(/[?&]$/, "");
    url += (url.indexOf("?") > -1 ? "&" : "?") + "r=" + Date.now();
    loadScript(url, done, function () {
      diag.failed.push(mod.name + " 重新加载失败");
      done();
    });
  }

  function refetchAll(list, i, done) {
    if (i >= list.length) return done();
    refetch(list[i], function () { refetchAll(list, i + 1, done); });
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function showPanel(title, detail) {
    var screen = document.getElementById("screen");
    if (!screen) return;
    var info = MODULES.map(function (m) {
      return m.name + "：" + (m.globals.every(has) ? "正常" : "未生效");
    });
    var extra = [];
    if (diag.errors && diag.errors.length) extra = extra.concat(diag.errors.slice(0, 3));
    if (diag.failed && diag.failed.length) extra = extra.concat(diag.failed.slice(0, 3));
    screen.innerHTML =
      '<div style="padding:28px 22px;color:#d8dee6;font-size:14px;line-height:1.9;max-width:560px">' +
        '<div style="font-size:17px;color:#e8b06a;margin-bottom:10px">' + esc(title) + '</div>' +
        (detail ? '<div style="color:#e09a9a;word-break:break-all;margin-bottom:10px">' + esc(detail) + '</div>' : '') +
        '<div style="color:#8f9aa6;font-size:12px;margin-bottom:6px">' + info.join('　·　') + '</div>' +
        (extra.length ? '<div style="color:#8f9aa6;font-size:12px;word-break:break-all">' + extra.map(esc).join('<br>') + '</div>' : '') +
        '<div style="margin-top:16px"><button id="boot-retry" style="background:#2a3138;color:#e8eef5;border:1px solid #4a5560;' +
        'border-radius:6px;padding:9px 22px;font-size:14px;cursor:pointer">重试</button></div>' +
      '</div>';
    var btn = document.getElementById("boot-retry");
    if (btn) {
      btn.addEventListener("click", function () {
        btn.disabled = true;
        btn.textContent = "正在重试…";
        diag.errors.length = 0;
        diag.failed.length = 0;
        repaired = false;
        var miss = missing();
        if (!miss.length) { start(); return; }
        refetchAll(miss, 0, function () { start(); });
      });
    }
  }

  function boot() {
    try {
      window.addEventListener("beforeunload", function () {
        typeof STATS !== "undefined" && STATS.persist(!0);
      });
      window.SPIRE_UI.bind();
      window.SPIRE_UI.render();
    } catch (err) {
      if (window.console) console.error(err);
      showPanel("启动时出现错误", String((err && err.message) || err));
    }
  }

  function start() {
    var miss = missing();
    if (miss.length) {
      if (!repaired) {
        repaired = true;
        var screen = document.getElementById("screen");
        if (screen && !screen.innerHTML.replace(/\s/g, "")) {
          screen.innerHTML = '<div style="padding:40px;color:#8f9aa6;font-size:14px">正在加载资源…</div>';
        }
        refetchAll(miss, 0, function () {
          if (missing().length) {
            showPanel("游戏资源未加载完整", "已尝试自动重新加载，仍然缺少：" +
              missing().map(function (m) { return m.name; }).join("、"));
            return;
          }
          start();
        });
        return;
      }
      showPanel("游戏资源未加载完整", "缺少：" + miss.map(function (m) { return m.name; }).join("、"));
      return;
    }
    boot();
  }

  start();
})();
