/* 手机版分辨率感知布局：按视口尺寸计算 CSS 变量，替代固定 vh/px 硬编码。
   桌面端与竖屏不启用；所有默认值在 CSS 中兜底，脚本缺失也能正常显示。 */
(function () {
  "use strict";
  var root = document.documentElement;
  var timer = null;
  var battleTimer = null;
  var battleObserver = null;
  var KEYS = [
    "--ui-scale", "--hand-h", "--card-w", "--card-h", "--pp-size", "--enemy-size",
    "--energy-size", "--turn-w", "--turn-h", "--tap-h", "--hand-ml", "--hand-mr",
    "--stage-cols", "--log-w", "--log-max-h", "--log-top", "--enemy-shift", "--log-left",
    "--f-card", "--f-name", "--f-enemy", "--f-hp", "--f-log", "--menu-left", "--menu-cols"
  ];

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function r(v) { return Math.round(v); }
  function mq(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }

  function isPhoneLike() {
    return mq("(pointer:coarse)") || (window.innerWidth <= 820 && window.innerHeight <= 560);
  }
  function active() {
    return isPhoneLike() && mq("(orientation:landscape)");
  }

  function clear() {
    root.classList.remove("ui-mobile");
    root.classList.remove("enemy-anchor-init");
    root.classList.remove("enemy-anchor-ready");
    root.removeAttribute("data-ui-tier");
    root.removeAttribute("data-ui-width");
    for (var i = 0; i < KEYS.length; i++) root.style.removeProperty(KEYS[i]);
    if (window.SPIRE_LAYOUT) { window.SPIRE_LAYOUT.info = null; window.SPIRE_LAYOUT.battle = null; }
  }

  /* 日志靠右这件事不依赖 ui-mobile 是否命中：
     手机横屏（含 iPad、含「请求桌面网站」模式）一律右锚定，桌面宽屏保持原设计。 */
  function syncLogSide() {
    var landscape = mq("(orientation:landscape)");
    var handheld = mq("(pointer:coarse)") || (window.innerWidth <= 1100 && window.innerHeight <= 620);
    if (landscape && handheld) enforceLogRight();
    else clearLogInline();
  }

  /* iOS Safari 会把样式表里的 right:...!important 让位给旧缓存里的 left 定位，
     导致部分真机日志始终贴在左侧。内联 !important 优先级高于任何样式表规则，
     因此这里直接把日志锁定在右侧安全区，作为与样式表无关的最后一道保险。 */
  function clearLogInline() {
    var log = document.querySelector(".log");
    if (!log) return;
    ["left", "right", "top", "width", "max-height", "position", "padding-right"].forEach(function (p) {
      log.style.removeProperty(p);
    });
  }

  function enforceLogRight() {
    var log = document.querySelector(".log");
    if (!log) return;
    if (!document.body || !document.body.classList.contains("show-battle-log")) return;
    log.style.setProperty("position", "fixed", "important");
    log.style.setProperty("left", "auto", "important");
    log.style.setProperty("bottom", "auto", "important");
    /* 先写 0 兜底：个别 WebView 不支持 env() 时整条声明会被丢弃，
       这里明确贴死屏幕最右侧，避免回落到旧缓存里的左侧定位。 */
    log.style.setProperty("right", "0px", "important");
    /* 贴边后内容避开圆角/刘海：安全区只作用于内边距，不改变浮层贴边位置 */
    if (window.CSS && CSS.supports && CSS.supports("padding-right", "env(safe-area-inset-right,0px)")) {
      log.style.setProperty("padding-right", "calc(6px + env(safe-area-inset-right,0px))", "important");
    }
    var v;
    v = root.style.getPropertyValue("--log-top");
    if (v) log.style.setProperty("top", v.trim(), "important");
    v = root.style.getPropertyValue("--log-w");
    if (v) log.style.setProperty("width", v.trim(), "important");
    v = root.style.getPropertyValue("--log-max-h");
    if (v) log.style.setProperty("max-height", v.trim(), "important");
  }

  function plan() {
    if (!active()) { clear(); syncLogSide(); return; }

    var w = window.innerWidth || root.clientWidth || 844;
    var h = window.innerHeight || root.clientHeight || 390;
    var shortSide = Math.min(w, h);
    var tier = shortSide <= 355 ? "xs" : shortSide <= 390 ? "sm" : shortSide <= 430 ? "md" : "lg";
    var widthTier = w <= 700 ? "narrow" : (w <= 900 ? "standard" : "wide");
    var scale = clamp(shortSide / 390, 0.92, 1.12);

    /* 顶栏 + 遗物栏固定占用约 62px；先给战斗舞台留够头像+血条+机制行，
       剩余高度才分给手牌，避免小屏手牌压住角色面板。 */
    var topReserve = 62;
    var stageMin = clamp(h * 0.45, 168, 230);
    var handH = clamp(r(h - topReserve - stageMin), 118, r(h * 0.45));

    var cardW = clamp(r(h * 0.27), 80, r(118 * scale));
    var cardH = clamp(r(h * 0.31), 100, r(140 * scale));
    var energy = clamp(r(56 * scale), 52, 64);
    var turnW = clamp(r(112 * scale), 104, 126);
    var turnH = clamp(r(44 * scale), 42, 50);
    var tapH = clamp(r(34 * scale), 34, 40);
    var pp = clamp(r(Math.min(w * 0.13, h * 0.22)), r(58 * scale), r(88 * scale));
    var ep = clamp(r(Math.min(w * 0.105, h * 0.19)), r(44 * scale), r(72 * scale));
    var stageLeft = w >= 880 ? 30 : 34;
    var logW = clamp(r(w * 0.22), 148, Math.min(210, r(w * 0.28)));
    /* 日志只占战斗舞台上方的空白带：宽度限制在左侧玩家栏内，
       高度截止到玩家面板顶部，因此开启后也不会压住头像、血条或怪物。 */
    var logTop = 66;
    var playerTop = (h - handH - 8) - (pp + 16);
    var logMaxH = clamp(r(playerTop - logTop - 6), 42, 140);
    var menuLeft = clamp(r(w * 0.25), 178, 236);
    var menuCols = w >= 880 ? 3 : 2;

    var f = function (base, lo, hi) { return (clamp(r(base * scale * 10) / 10, lo, hi)) + "px"; };
    var vars = {
      "--ui-scale": scale.toFixed(3),
      "--hand-h": handH + "px",
      "--card-w": cardW + "px",
      "--card-h": cardH + "px",
      "--pp-size": pp + "px",
      "--enemy-size": ep + "px",
      "--energy-size": energy + "px",
      "--turn-w": turnW + "px",
      "--turn-h": turnH + "px",
      "--tap-h": tapH + "px",
      "--hand-ml": (energy + 20) + "px",
      "--hand-mr": (turnW + 14) + "px",
      "--stage-cols": stageLeft + "% " + (100 - stageLeft) + "%",
      "--log-w": logW + "px",
      "--log-max-h": logMaxH + "px",
      "--log-top": logTop + "px",
      "--f-card": f(9.5, 9, 11),
      "--f-name": f(10.5, 10, 12),
      "--f-enemy": f(10.5, 10, 12),
      "--f-hp": f(10, 9.5, 11.5),
      "--f-log": f(9, 9, 10.5),
      "--menu-left": menuLeft + "px",
      "--menu-cols": String(menuCols)
    };

    root.classList.add("ui-mobile");
    root.setAttribute("data-ui-tier", tier);
    root.setAttribute("data-ui-width", widthTier);
    for (var k in vars) if (Object.prototype.hasOwnProperty.call(vars, k)) root.style.setProperty(k, vars[k]);
    window.SPIRE_LAYOUT.info = {
      w: w, h: h, tier: tier, widthTier: widthTier, scale: scale,
      handH: handH, cardW: cardW, cardH: cardH, stageMin: stageMin,
      logW: logW, logMaxH: logMaxH, logTop: logTop, playerTopEstimate: playerTop
    };
    enforceLogRight();
    planBattle();
    watchBattle();
  }
  /* 战斗界面渲染后再按真实怪物位置微调：
     日志贴屏幕最右，怪物整体右移贴到日志左侧（留 gap），只有空间不够时才往左让。 */
  function planBattle() {
    if (!active()) return;
    enforceLogRight();
    var w = window.innerWidth || root.clientWidth;
    var list = document.querySelectorAll(".battle-stage .enemy-row .enemy");
    var player = document.querySelector(".battle-stage .player-panel");
    var relicBar = document.querySelector(".bt-relicbar");
    var logW = parseFloat(root.style.getPropertyValue("--log-w")) || 190;
    var gap = 12;
    /* 浮层贴屏幕最右侧，左边界即为视口宽度减去日志宽度 */
    var logLeftTarget = w - logW;
    var logTop = 66;
    if (relicBar && relicBar.getClientRects().length) {
      logTop = Math.round(relicBar.getBoundingClientRect().bottom + 3);
    }
    /* 元素可能已经带着上一次的左移量，先还原成未偏移坐标再计算 */
    var currentShift = -(parseFloat(root.style.getPropertyValue("--enemy-shift")) || 0);
    var enemyLeft = Infinity, enemyRight = 0, found = false;
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (!el.getClientRects().length) continue;
      var box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      found = true;
      enemyLeft = Math.min(enemyLeft, box.left + currentShift);
      enemyRight = Math.max(enemyRight, box.right + currentShift);
    }
    if (!found) return;
    var playerRight = player ? player.getBoundingClientRect().right : w * 0.34;
    /* 位置与日志开关无关：始终按「日志展开时」的目标排布，
       这样点开关时怪物一动不动（关日志时右侧就空出日志那块地方）。 */
    var logOpen = !!(document.body && document.body.classList.contains("show-battle-log"));
    /* 怪物整体位移：正数右移（贴近日志左侧），负数左移（右侧空间不足时避让） */
    var targetRight = logLeftTarget - gap;
    var room = targetRight - enemyRight;
    /* 空间不够时才左移；极限位置贴到玩家栏右侧 4px，尽量不让日志压住怪物 */
    var leftGapMin = 4;
    var move;
    if (room >= 0) move = Math.min(room, Math.max(0, w - 6 - enemyRight));
    else move = -Math.min(-room, Math.max(0, enemyLeft - playerRight - leftGapMin));
    var logLeft = clamp(r(enemyRight + move + gap), 0, logLeftTarget);
    /* 日志已在怪物右侧，纵向可以一直用到手牌区上方，不必再避开玩家面板 */
    var h = window.innerHeight || root.clientHeight;
    var handH = parseFloat(root.style.getPropertyValue("--hand-h")) || 150;
    var logMaxH = clamp(r(h - handH - 8 - logTop - 6), 40, 140);
    /* 首次落位不做过渡；等一帧让布局稳定后再校准一次，避免进战斗时出现几像素跳动 */
    if (!root.classList.contains("enemy-anchor-ready")) {
      root.classList.add("enemy-anchor-init");
      window.requestAnimationFrame(function () {
        root.classList.add("enemy-anchor-ready");
        planBattle();
        root.classList.remove("enemy-anchor-init");
      });
    }
    root.style.setProperty("--enemy-shift", r(move) + "px");
    root.style.setProperty("--log-left", logLeft + "px");
    root.style.setProperty("--log-top", logTop + "px");
    root.style.setProperty("--log-max-h", logMaxH + "px");
    window.SPIRE_LAYOUT.battle = {
      enemyLeft: r(enemyLeft), enemyRight: r(enemyRight),
      playerRight: r(playerRight), move: r(move), logLeft: logLeft,
      logTop: logTop, logMaxH: logMaxH, logOpen: logOpen
    };
  }

  function scheduleBattle() {
    if (battleTimer) clearTimeout(battleTimer);
    battleTimer = setTimeout(function () {
      battleTimer = null;
      planBattle();
      syncLogSide();
    }, 60);
  }

  function watchBattle() {
    if (battleObserver || !window.MutationObserver) return;
    var screen = document.getElementById("screen");
    if (!screen) return;
    battleObserver = new MutationObserver(scheduleBattle);
    battleObserver.observe(screen, { childList: true, subtree: true });
  }

  function replanSoon() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { timer = null; plan(); }, 80);
  }

  window.SPIRE_LAYOUT = { replan: plan, placeBattle: planBattle, enforceLog: enforceLogRight, syncLog: syncLogSide, info: null, battle: null };
  plan();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", plan, { once: true });
  requestAnimationFrame(plan);
  window.addEventListener("resize", replanSoon, { passive: true });
  window.addEventListener("orientationchange", replanSoon, { passive: true });
  /* 日志开关只切换 body 的 class：既要重新锚定右侧，也要让怪物回到/离开贴日志的位置 */
  if (window.MutationObserver) {
    new MutationObserver(function () { syncLogSide(); scheduleBattle(); })
      .observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }
})();
