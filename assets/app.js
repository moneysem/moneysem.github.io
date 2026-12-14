/*!
 * 머니셈 공통 스크립트 — 숫자 포맷, 입력 보조, 프리셋
 * 외부 라이브러리 없이 동작합니다.
 */
(function () {
  "use strict";

  var WON = new Intl.NumberFormat("ko-KR");

  function fmt(n) {
    if (!isFinite(n)) return "0";
    return WON.format(Math.round(n));
  }

  function fmtWon(n) {
    return fmt(n) + "원";
  }

  function parseNum(str) {
    if (typeof str === "number") return str;
    var clean = String(str == null ? "" : str).replace(/[^\d.]/g, "");
    if (clean === "" || clean === ".") return 0;
    var v = parseFloat(clean);
    return isFinite(v) ? v : 0;
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  /** 10원 미만 절사 (국고금 관리법 제47조) — 부동소수점 오차 보정 */
  function trunc10(v) {
    return Math.floor((v + 1e-6) / 10) * 10;
  }

  /** input:text 에 천 단위 콤마를 자동으로 넣습니다. */
  function commaInput(el) {
    if (!el) return;
    var format = function () {
      var raw = el.value.replace(/[^\d]/g, "");
      if (raw === "") {
        el.value = "";
        return;
      }
      var num = parseInt(raw, 10);
      el.value = WON.format(num);
    };
    el.addEventListener("input", function (e) {
      var caretAtEnd = el.selectionStart === el.value.length;
      format();
      if (!caretAtEnd) {
        try {
          el.setSelectionRange(el.value.length, el.value.length);
        } catch (err) {}
      }
      el.dispatchEvent(new CustomEvent("valuechange", { bubbles: true }));
      if (e) e.stopPropagation();
    });
    el.addEventListener("focus", function () {
      if (el.value === "0") el.select();
    });
    format();
  }

  /** 값 읽기 (콤마 제거). unit: 'man' 이면 만원 단위 */
  function val(el, unit) {
    if (!el) return 0;
    var n = parseNum(el.value);
    return unit === "man" ? n * 10000 : n;
  }

  function setVal(el, n, unit) {
    if (!el) return;
    var v = unit === "man" ? Math.round(n / 10000) : Math.round(n);
    el.value = v === 0 ? "" : WON.format(v);
    el.dispatchEvent(new CustomEvent("valuechange", { bubbles: true }));
  }

  /** 프리셋 칩: <button class="chip" data-target="salary" data-value="5000">5,000만</button> */
  function bindChips(scope, onChange) {
    scope = scope || document;
    scope.querySelectorAll(".chip[data-target]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var target = document.getElementById(chip.getAttribute("data-target"));
        if (!target) return;
        var value = chip.getAttribute("data-value");
        var unit = chip.getAttribute("data-unit") || "";
        target.value = unit === "man" || target.dataset.unit === "man" ? WON.format(parseInt(value, 10)) : WON.format(parseInt(value, 10));
        target.dispatchEvent(new Event("input", { bubbles: true }));
        target.dispatchEvent(new CustomEvent("valuechange", { bubbles: true }));
        scope.querySelectorAll('.chip[data-target="' + chip.getAttribute("data-target") + '"]').forEach(function (c) {
          c.setAttribute("aria-pressed", c === chip ? "true" : "false");
        });
        if (onChange) onChange();
      });
    });
  }

  /** 결과 숫자에 짧은 강조 애니메이션 */
  function pulse(el) {
    if (!el) return;
    el.classList.remove("js-pulse");
    void el.offsetWidth;
    el.classList.add("js-pulse");
  }

  /** 결과 카드 전체를 텍스트로 복사 */
  function bindCopy(root) {
    root.querySelectorAll("[data-copy-result]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var card = btn.closest(".result-card") || btn.closest(".card");
        if (!card) return;
        var lines = [];
        var label = card.querySelector(".result-label");
        if (label) {
          var clone = label.cloneNode(true);
          clone.querySelectorAll("button").forEach(function (b) { b.remove(); });
          lines.push("[머니셈] " + clone.textContent.trim());
        }
        var value = card.querySelector(".result-value");
        if (value) lines.push("· " + value.textContent.trim().replace(/\s+/g, " "));
        card.querySelectorAll(".kv-row").forEach(function (row) {
          var dt = row.querySelector("dt"), dd = row.querySelector("dd");
          if (dt && dd) lines.push("· " + dt.textContent.trim().replace(/\s+/g, " ") + ": " + dd.textContent.trim());
        });
        lines.push("- 기준: 2026년 요율·세법, 머니셈");
        var text = lines.join("\n");
        var done = function () {
          var old = btn.textContent;
          btn.textContent = "복사됨";
          btn.classList.add("done");
          setTimeout(function () { btn.textContent = old; btn.classList.remove("done"); }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
        } else {
          fallbackCopy(text, done);
        }
      });
    });
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) {}
    document.body.removeChild(ta);
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-comma]").forEach(commaInput);
    var y = document.getElementById("thisYear");
    if (y) y.textContent = String(new Date().getFullYear());
    bindCopy(document);
    // 현재 페이지 표시
    var path = location.pathname.split("/").pop() || "index.html";
    document.querySelectorAll(".nav a").forEach(function (a) {
      if (a.getAttribute("href") === path) a.setAttribute("aria-current", "page");
    });
  });

  window.MoneySem = {
    fmt: fmt,
    fmtWon: fmtWon,
    parseNum: parseNum,
    clamp: clamp,
    trunc10: trunc10,
    commaInput: commaInput,
    val: val,
    setVal: setVal,
    bindChips: bindChips,
    pulse: pulse
  };
})();
