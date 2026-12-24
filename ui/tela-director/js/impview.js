/* impview.js - folder picker dialog via tela-fs list/drives (no file upload input) */
(function () {
  "use strict";
  var modal = null;
  var T = {
    title: "\u9009\u62e9\u6587\u4ef6\u5939",
    up: "\u2191 \u4e0a\u4e00\u7ea7",
    ph: "\u8f93\u5165\u5b8c\u6574\u6587\u4ef6\u5939\u8def\u5f84\u540e\u6309\u56de\u8f66",
    loading: "\u8bfb\u53d6\u4e2d\u2026",
    empty: "\uff08\u8fd9\u4e2a\u6587\u4ef6\u5939\u91cc\u6ca1\u6709\u5b50\u6587\u4ef6\u5939\uff0c\u53ef\u76f4\u63a5\u70b9\u53f3\u4e0b\u89d2\u300c\u9009\u62e9\u6b64\u6587\u4ef6\u5939\u300d\uff09",
    cur: "\u5f53\u524d\uff1a",
    cancel: "\u53d6\u6d88",
    pick: "\u9009\u62e9\u6b64\u6587\u4ef6\u5939",
    fail: "\u65e0\u6cd5\u6253\u5f00\uff1a",
    need: "\u8bf7\u5148\u8fdb\u5165\u8981\u9009\u62e9\u7684\u6587\u4ef6\u5939",
    home: "\u4e3b\u76ee\u5f55",
    folder: "\u6587\u4ef6\u5939"
  };

  function closePicker() {
    if (modal) { try { modal.remove(); } catch (e) { } modal = null; }
    document.removeEventListener("keydown", onEsc, true);
  }
  function onEsc(e) { if (e.key === "Escape") closePicker(); }

  async function postFs(payload) {
    var res = await fetch("/api/qwen-studio/tela-fs", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    var data = {};
    try { data = await res.json(); } catch (e) { }
    if (!res.ok || !data.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
    return data;
  }

  function joinDir(base, name) {
    var d = String(base || "");
    var sep = d.indexOf("\\") >= 0 ? "\\" : "/";
    return d.replace(/[\\/]+$/, "") + sep + name;
  }

  window.__openImpDirPicker = async function () {
    if (modal) { closePicker(); return; }
    var ov = document.createElement("div");
    ov.id = "impDirModal";
    ov.style.cssText = "position:fixed;inset:0;z-index:401;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center";
    var btn = "border:1px solid #2b3240;background:#1a1e27;color:#c8d6e5;border-radius:6px;font-size:11px;padding:3px 8px;cursor:pointer;line-height:16px";
    var drv = "border:1px solid #2b3240;background:#141821;color:#a9c7e8;border-radius:5px;font-size:11px;padding:2px 7px;cursor:pointer;line-height:16px";
    var h = "";
    h += '<div style="background:#14151b;border:1px solid #303647;border-radius:10px;width:min(560px,92vw);max-height:78vh;display:flex;flex-direction:column;box-shadow:0 18px 50px rgba(0,0,0,.6);color:#ccd4e2;font-size:12px">';
    h += '<div style="display:flex;align-items:center;gap:6px;padding:7px 10px;border-bottom:1px solid #252a36;font-weight:600"><span>' + T.folder + ' ' + T.title + '</span><span style="flex:1"></span><button type="button" id="impDirClose" style="border:none;background:transparent;color:#93a4b8;font-size:14px;cursor:pointer;line-height:16px">X</button></div>';
    h += '<div style="display:flex;align-items:center;gap:5px;padding:6px 10px;border-bottom:1px solid #20242e">';
    h += '<button type="button" id="impDirUp" style="' + btn + '">' + T.up + '</button>';
    h += '<input id="impDirPath" type="text" placeholder="' + T.ph + '" style="flex:1;min-width:0;background:#0f1218;border:1px solid #2b3240;border-radius:6px;color:#dfe9ef;font-family:inherit;font-size:11px;padding:3px 6px;outline:none">';
    h += '</div><div id="impDirDrives" style="display:flex;align-items:center;flex-wrap:wrap;gap:4px;padding:5px 10px;border-bottom:1px solid #20242e"></div>';
    h += '<div id="impDirList" style="flex:1;min-height:120px;max-height:46vh;overflow:auto;padding:4px 6px"></div>';
    h += '<div style="display:flex;align-items:center;gap:6px;padding:6px 10px;border-top:1px solid #252a36">';
    h += '<span id="impDirCur" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#8a93a6;font-size:11px"></span>';
    h += '<button type="button" id="impDirCancel" style="' + btn + '">' + T.cancel + '</button>';
    h += '<button type="button" id="impDirPick" style="' + btn + ';border-color:rgba(34,211,238,.5);background:rgba(34,211,238,.15);color:#8ae9fa">' + T.pick + '</button>';
    h += '</div></div>';
    ov.innerHTML = h;
    document.body.appendChild(ov);
    modal = ov;
    document.addEventListener("keydown", onEsc, true);
    ov.addEventListener("mousedown", function (ev) { if (ev.target === ov) closePicker(); });

    var $ = function (id) { return ov.querySelector("#" + id); };
    var listEl = $("impDirList"), pathEl = $("impDirPath"), curEl = $("impDirCur"), upEl = $("impDirUp");
    var cur = "", parent = "";

    async function enter(dir) {
      listEl.innerHTML = '<div style="padding:8px;color:#8a93a6;font-size:11px">' + T.loading + '</div>';
      upEl.disabled = true;
      try {
        var j = await postFs({ action: "list", path: dir });
        cur = j.path; parent = j.parent || "";
        pathEl.value = cur;
        upEl.disabled = !parent || parent === cur;
        curEl.textContent = T.cur + cur;
        var dirs = (j.entries || []).filter(function (x) { return x.isDir; })
          .sort(function (a, b) { return a.name.localeCompare(b.name, "zh-CN"); });
        listEl.innerHTML = "";
        if (!dirs.length) {
          listEl.innerHTML = '<div style="padding:8px;color:#8a93a6;font-size:11px">' + T.empty + '</div>';
          return;
        }
        dirs.forEach(function (d) {
          var b = document.createElement("button");
          b.type = "button";
          b.style.cssText = "display:flex;align-items:center;gap:6px;width:100%;height:24px;padding:0 6px;border:none;background:transparent;color:#c8d6e5;font-size:12px;border-radius:5px;cursor:pointer;text-align:left";
          b.textContent = "[" + T.folder + "] " + d.name;
          b.onmouseover = function () { b.style.background = "rgba(108,140,255,.14)"; };
          b.onmouseout = function () { b.style.background = "transparent"; };
          b.onclick = function () { enter(joinDir(j.path, d.name)); };
          listEl.appendChild(b);
        });
      } catch (e) {
        cur = ""; parent = "";
        curEl.textContent = T.fail + String(e.message || e);
        listEl.innerHTML = '<div style="padding:8px;color:#f5b942;font-size:11px">' + String(e.message || e).replace(/</g, "&lt;") + '</div>';
      }
    }

    async function initDrives() {
      var dEl = $("impDirDrives");
      var info = { drives: [], home: "" };
      try { info = await postFs({ action: "drives" }); } catch (e) { dEl.textContent = String(e.message || e); return; }
      dEl.innerHTML = "";
      var addBtn = function (label, title, dir) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = label; b.title = title || dir; b.style.cssText = drv;
        b.onclick = function () { enter(dir); };
        dEl.appendChild(b);
      };
      (info.drives || []).forEach(function (d) { addBtn(d.name, d.path, d.path); });
      if (info.home) addBtn(T.home, info.home, info.home);
      var start = (_impDir && String(_impDir).trim()) || "";
      if (!start && info.drives && info.drives.length) {
        var dd = info.drives.find(function (d) { return /^D:/i.test(d.name); });
        start = (dd || info.drives[0]).path;
      }
      if (!start) start = info.home || "";
      if (start) enter(start);
    }

    $("impDirClose").onclick = closePicker;
    $("impDirCancel").onclick = closePicker;
    upEl.onclick = function () { if (parent) enter(parent); };
    pathEl.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); enter(pathEl.value.trim()); } });
    $("impDirPick").onclick = function () {
      if (!cur) { try { toast(T.need); } catch (e) { } return; }
      _impDir = cur;
      try { localStorage.setItem(IMP_LS, _impDir); } catch (e) { }
      closePicker();
      try { renderImportView(true); } catch (e) { }
    };
    initDrives();
  };

  /* 导入页素材卡：与「全部」页完全同款卡片（缩略图/名称智能截断/时长徽章/悬停试播/点击预览/右键菜单） */
  window.makeImpCard = function (f, abs, url) {
    var escFn = (typeof esc === "function") ? esc : function (s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    };
    var durOk = typeof f.dur === "number" && isFinite(f.dur) && f.dur > 0;
    var a = { id: "imp:" + abs, name: f.name, kind: f.kind, url: url, dur: durOk ? f.dur : undefined,
      impAbs: abs, impRel: f.rel, impDir: f.dir || "" };
    var d = document.createElement("div");
    d.className = "card" + (f.sel ? " sel" : "");
    var inner;
    if (f.kind === "vid") inner = '<video muted preload="none" playsinline data-src="' + escFn(a.url) + '"></video>';
    else if (f.kind === "aud") inner = '<div class="aud-art">&#127925;</div>';
    else inner = '<img src="' + escFn(a.url) + '" loading="lazy" decoding="async" alt="' + escFn(a.name || "") + '">';
    var html = '<div class="thumb">' + inner + '</div>';
    if (typeof isFav === "function" && isFav(a)) html += '<span class="favmark">\u2605</span>';
    html += (typeof nameRowHtml === "function") ? nameRowHtml(a.name)
      : '<span class="tag" title="' + escFn(a.name || "") + '">' + escFn(a.name || "") + '</span>';
    if (f.kind !== "img" && durOk) html += '<span class="mdur">' + fmtDur(f.dur) + '</span>';
    html += '<span class="del">&#10005;</span>';
    d.innerHTML = html;

    var setDur = function (dur) {
      if (!(Number.isFinite(dur) && dur > 0)) return;
      f.dur = Math.round(dur * 1000) / 1000;
      a.dur = f.dur;
      var bd = d.querySelector(".mdur"), dt = fmtDur(f.dur);
      if (!bd && dt) { var sp = document.createElement("span"); sp.className = "mdur"; sp.textContent = dt; d.appendChild(sp); }
      else if (bd && dt) bd.textContent = dt;
    };
    if (f.kind === "vid") {
      var vd = d.querySelector("video");
      if (vd) vd.addEventListener("loadedmetadata", function () {
        if (!durOk) { durOk = true; setDur(vd.duration); }
      }, { once: true });
    } else if (f.kind === "aud") {
      try {
        var au = new Audio();
        au.preload = "metadata";
        au.addEventListener("loadedmetadata", function () { setDur(au.duration); }, { once: true });
        au.src = url;
      } catch (e) { }
    }
    d.onclick = function (ev) {
      var t = ev.target;
      if (t && t.classList && t.classList.contains("del")) {
        ev.stopPropagation();
        if (typeof S !== "undefined" && S.src === "fav" && typeof toggleFav === "function") { toggleFav(a); return; }
        try { _impFiles = _impFiles.filter(function (x) { return x !== f; }); renderImportView(); } catch (e) { }
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) {
        f.sel = !f.sel;
        d.classList.toggle("sel", !!f.sel);
      } else {
        _impFiles.forEach(function (x) { x.sel = false; });
        var bodyEl = document.getElementById("impBody");
        if (bodyEl) bodyEl.querySelectorAll(".card").forEach(function (c) { c.classList.remove("sel"); });
        f.sel = true;
        d.classList.add("sel");
        try { previewAsset(a); } catch (e) { }
      }
    };
    d.oncontextmenu = function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      openCardMenu(a, ev.clientX, ev.clientY);
    };
    d.onmouseenter = function () {
      if (f.kind !== "vid") return;
      var v = d.querySelector(".thumb video"); if (!v) return;
      if (v.dataset.src && !v.src) { v.preload = "auto"; v.src = v.dataset.src; v.removeAttribute("data-src"); }
      v.muted = true; v.loop = true; v.playsInline = true;
      try { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { }); } catch (e) { }
    };
    d.onmouseleave = function () {
      if (f.kind === "vid") {
        var v = d.querySelector(".thumb video");
        if (v) { try { v.pause(); v.currentTime = 0; } catch (e) { } }
      }
      try { closeCardHover(); } catch (e) { }
    };
    return d;
  };
})();
