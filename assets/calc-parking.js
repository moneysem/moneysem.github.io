/*!
 * 파킹통장·예적금 세후 이자 계산 — 2026년 기준
 * 구간별 차등금리(최대 4구간, 1구간 단독 입력 가능), 일할 단리 / 월복리
 * 이자소득세 15.4% · 조합등예탁금 1.4%·5.9%(2026년 가입분) · 비과세
 */
(function () {
  "use strict";

  var M = null;
  var MAX_TIERS = 4;

  /** 기본 구간: 50만 원까지 7% · 500만 원까지 2.8% · 초과분 0.1% (3구간) */
  var DEFAULT_TIERS = [
    { limit: "50", rate: "7" },
    { limit: "500", rate: "2.8" },
    { limit: null, rate: "0.1" }
  ];

  /**
   * 과세 유형 (2026년 12월 현행)
   * - general: 소득세 14% + 지방소득세 1.4%
   * - coop14 : 조합등예탁금(조특법 제89조의3) — 소득세 0%, 농특세 1.4% (2025년까지 가입분, 요건 충족 2026~2028년 가입분)
   * - coop59 : 조합등예탁금 요건 밖 2026년 가입분 — 소득세 5%, 농특세 0.9% (지방소득세 없음)
   * - exempt : 비과세종합저축 등 — 0%
   */
  var TAX = {
    general: { label: "일반과세", rate: 0.154, income: 0.14, local: 0.014 },
    coop14: { label: "조합 예탁금(비과세)", rate: 0.014, income: 0, agri: 0.014 },
    coop59: { label: "조합 예탁금(5% 분리과세)", rate: 0.059, income: 0.05, agri: 0.009 },
    exempt: { label: "비과세", rate: 0, income: 0 }
  };

  function init() {
    M = window.MoneySem;
  }

  /**
   * 원금을 구간별로 나눕니다.
   * limits: [1구간 상한, 2구간 상한, …, (마지막 직전)구간 상한] (원)
   *   마지막 구간은 상한이 없고 남은 금액 전체를 가져갑니다.
   *   limits가 빈 배열이면 구간이 1개 → [원금] 전체가 1구간 금액입니다.
   * 반환: 길이 limits.length + 1 인 배열.
   *   상한이 비어 있거나(0) 0원·같은 값·이전 구간보다 작으면 그 구간은 0원으로 건너뜁니다.
   */
  function split(principal, limits) {
    limits = limits || [];
    var n = limits.length + 1;
    var parts = new Array(n);
    var prev = 0;
    for (var i = 0; i < n - 1; i++) {
      var lim = Math.max(prev, Math.max(0, limits[i] || 0));
      parts[i] = Math.min(principal, lim) - Math.min(principal, prev);
      if (parts[i] < 0) parts[i] = 0;
      prev = lim;
    }
    parts[n - 1] = Math.max(principal - prev, 0);
    return parts;
  }

  /**
   * @param {object} p
   *   principal: 원금(원), months: 개월, taxType: 과세 유형, compound: 월복리 여부
   *   rates: 구간별 연 금리(%). 배열 길이가 곧 활성 구간 수(1~4)
   *   limits: 1~ (구간 수 − 1)구간 상한(원). 마지막 구간은 상한 없음
   */
  function calc(p) {
    if (!M) init();
    var principal = Math.max(0, p.principal || 0);
    var months = Math.max(0, p.months || 0);
    var ratesIn = p.rates || [0];
    var n = Math.max(1, Math.min(MAX_TIERS, ratesIn.length || 1));
    var i;
    var rates = [];
    for (i = 0; i < n; i++) {
      rates.push(Math.max(0, Math.min(30, ratesIn[i] || 0)) / 100);
    }
    var limIn = p.limits || [];
    var limits = [];
    for (i = 0; i < n - 1; i++) {
      limits.push(Math.max(0, limIn[i] || 0));
    }
    var taxKey = TAX[p.taxType] ? p.taxType : "general";
    var taxDef = TAX[taxKey];
    var parts = split(principal, limits);
    var days = Math.round((months * 365) / 12);

    var tierInterest = [];
    for (i = 0; i < n; i++) tierInterest.push(0);
    var gross = 0;

    if (p.compound) {
      // 월복리: 매월 말 잔액에 구간별 금리를 1/12씩 적용하고 이자를 원금에 더함
      var balance = principal;
      var wholeMonths = Math.floor(months);
      var frac = months - wholeMonths;
      for (var m = 0; m < wholeMonths; m++) {
        var portion = split(balance, limits);
        var add = 0;
        for (var j = 0; j < n; j++) {
          var it = portion[j] * rates[j] / 12;
          tierInterest[j] += it;
          add += it;
        }
        balance += add;
      }
      if (frac > 0) {
        var portion2 = split(balance, limits);
        for (var k = 0; k < n; k++) {
          tierInterest[k] += portion2[k] * rates[k] * frac / 12;
        }
      }
      for (i = 0; i < n; i++) gross += tierInterest[i];
    } else {
      // 일할 단리: 구간별 금액 × 연이율 × 일수 ÷ 365
      for (i = 0; i < n; i++) {
        tierInterest[i] = parts[i] * rates[i] * (days / 365);
        gross += tierInterest[i];
      }
    }
    gross = Math.floor(gross);

    var incomeTax = 0;
    var localTax = 0;
    var agriTax = 0;
    if (taxKey === "general") {
      incomeTax = M.trunc10(gross * taxDef.income);
      localTax = M.trunc10(incomeTax * 0.1);
    } else if (taxDef.income || taxDef.agri) {
      // 조합등예탁금: 소득세와 농특세를 따로 계산하고 지방소득세는 부과하지 않습니다.
      incomeTax = M.trunc10(gross * (taxDef.income || 0));
      agriTax = M.trunc10(gross * (taxDef.agri || 0));
    }
    var tax = incomeTax + localTax + agriTax;
    var net = gross - tax;

    var effGross = principal > 0 && days > 0 ? (gross / principal) * (365 / days) : 0;
    var effNet = principal > 0 && days > 0 ? (net / principal) * (365 / days) : 0;

    return {
      principal: principal,
      months: months,
      days: days,
      tierCount: n,
      parts: parts,
      limits: limits,
      rates: rates,
      // 구간별 이자도 1원 미만 부동소수점 오차를 보정해 내림합니다(예: 4,500,000 × 2.8% = 125,999.999… → 126,000).
      tierInterest: tierInterest.map(function (v) { return Math.floor(v + 1e-6); }),
      gross: gross,
      incomeTax: incomeTax,
      localTax: localTax,
      agriTax: agriTax,
      tax: tax,
      net: net,
      maturity: principal + net,
      effGross: effGross,
      effNet: effNet,
      taxLabel: taxDef.label,
      perDay: days > 0 ? gross / days : 0,
      perMonthNet: months > 0 ? net / months : 0,
      compound: !!p.compound
    };
  }

  window.MoneyCalcParking = { calc: calc, split: split, MAX_TIERS: MAX_TIERS, DEFAULTS: DEFAULT_TIERS };

  document.addEventListener("DOMContentLoaded", function () {
    var root = document.getElementById("parkingCalc");
    if (!root) return;
    init();

    var $ = function (id) { return document.getElementById(id); };
    var principalEl = $("principal");
    var monthsEl = $("months");
    var tierList = $("tierList");
    var addBtn = $("tierAdd");
    var resetBtn = $("tierReset");
    var tierInfo = $("tierInfo");

    var out = {
      net: $("pNet"),
      netSub: $("pNetSub"),
      gross: $("pGross"),
      tax: $("pTax"),
      taxDetail: $("pTaxDetail"),
      maturity: $("pMaturity"),
      effGross: $("pEffGross"),
      effNet: $("pEffNet"),
      perDay: $("pPerDay"),
      perMonth: $("pPerMonth"),
      days: $("pDays"),
      table: $("pTierTable"),
      tierCopy: $("pTierCopy"),
      warn: $("pWarn")
    };

    function readTax() {
      var el = root.querySelector('input[name="taxType"]:checked');
      return el ? el.value : "general";
    }
    function readCompound() {
      var el = root.querySelector('input[name="periodType"]:checked');
      return el ? el.value === "compound" : false;
    }

    /** 현재 구간 행을 입력 상태 문자열로 읽습니다. 마지막 구간의 상한은 null */
    function readState() {
      var rows = tierList.querySelectorAll(".tier-row");
      var arr = [];
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var isLast = i === rows.length - 1;
        var limEl = row.querySelector(".tier-limit");
        var rateEl = row.querySelector(".tier-rate");
        arr.push({
          limit: isLast ? null : (limEl ? limEl.value.replace(/[^\d]/g, "") : ""),
          rate: rateEl ? rateEl.value.replace(/[^\d.]/g, "") : ""
        });
      }
      return arr;
    }

    /** 현재 구간 행의 계산용 값(원·%)을 읽습니다 */
    function readTiers() {
      var rows = tierList.querySelectorAll(".tier-row");
      var arr = [];
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var isLast = i === rows.length - 1;
        var limEl = row.querySelector(".tier-limit");
        var rateEl = row.querySelector(".tier-rate");
        arr.push({
          limitWon: isLast ? null : (limEl ? M.val(limEl, "man") : 0),
          rate: rateEl ? M.parseNum(rateEl.value) : 0
        });
      }
      return arr;
    }

    function fmtMan(digits) {
      if (digits === "" || digits == null) return "";
      return M.fmt(parseInt(digits, 10));
    }

    function rowHTML(t, idx, total) {
      var isLast = idx === total - 1;
      var no = idx + 1;
      var rateId = "rate" + no;
      var delLabel = no + "구간 삭제";
      var del =
        total > 1
          ? '<button type="button" class="tier-del" data-remove="' + idx + '" aria-label="' + delLabel + '" title="' + delLabel + '">✕</button>'
          : '<button type="button" class="tier-del" aria-label="1구간은 삭제할 수 없습니다" title="최소 1구간은 유지됩니다" disabled>✕</button>';
      var rateField =
        '<div class="field">' +
          '<label class="tier-label" for="' + rateId + '">연 금리</label>' +
          '<div class="input-wrap sm"><input id="' + rateId + '" class="tier-rate" type="text" inputmode="decimal" value="' + (t.rate || "") + '" autocomplete="off" /><span class="unit">%</span></div>' +
        '</div>';
      if (!isLast) {
        var limId = "limit" + no;
        return (
          '<div class="tier-row">' +
            '<div class="field">' +
              '<label class="tier-label" for="' + limId + '"><span class="n">' + no + '</span>상한 금액</label>' +
              '<div class="input-wrap sm"><input id="' + limId + '" class="tier-limit" type="text" inputmode="numeric" data-comma value="' + fmtMan(t.limit) + '" autocomplete="off" placeholder="예: 1,000" /><span class="unit">만원</span></div>' +
            '</div>' +
            rateField +
            del +
          '</div>'
        );
      }
      var lastLabel =
        total === 1
          ? '<span class="n">1</span>예치금 전액'
          : '<span class="n">' + no + '</span>' + (no - 1) + '구간 초과분';
      return (
        '<div class="tier-row tier-last">' +
          '<div class="field">' +
            '<label class="tier-label">' + lastLabel + '</label>' +
            '<div class="input-wrap sm is-fixed"><input type="text" value="제한 없음" disabled tabindex="-1" aria-hidden="true" /></div>' +
          '</div>' +
          rateField +
          del +
        '</div>'
      );
    }

    function buildRows(tiers) {
      var html = "";
      for (var i = 0; i < tiers.length; i++) html += rowHTML(tiers[i], i, tiers.length);
      tierList.innerHTML = html;
      // 새로 만든 상한 입력에도 천 단위 콤마 자동 포맷을 붙입니다.
      tierList.querySelectorAll(".tier-limit").forEach(function (el) {
        M.commaInput(el);
      });
      if (addBtn) {
        addBtn.disabled = tiers.length >= MAX_TIERS;
        addBtn.textContent = tiers.length >= MAX_TIERS ? "+ 구간 추가 (최대 4구간)" : "+ 구간 추가";
      }
    }

    function render() {
      var principal = M.val(principalEl, "man");
      var months = M.parseNum(monthsEl.value);
      var tiers = readTiers();
      var n = tiers.length;
      var limits = [];
      var rates = [];
      var i;
      for (i = 0; i < n; i++) {
        rates.push(tiers[i].rate);
        if (i < n - 1) limits.push(Math.max(0, tiers[i].limitWon || 0));
      }

      // 구간 한도 검증: 내림차순은 경고, 빈 값·0·중복은 건너뛴 구간으로 안내
      var warns = [];
      var infos = [];
      for (i = 1; i < n - 1; i++) {
        if (limits[i] > 0 && limits[i] < limits[i - 1]) {
          warns.push(
            (i + 1) + "구간 상한(" + M.fmt(limits[i]) + "원)이 " + i + "구간 상한(" + M.fmt(limits[i - 1]) + "원)보다 작습니다."
          );
        }
      }
      for (i = 0; i < n - 1; i++) {
        if (limits[i] <= 0) {
          infos.push((i + 1) + "구간 상한이 비어 있어 이 구간에는 금액이 배정되지 않습니다.");
        } else if (i > 0 && limits[i] === limits[i - 1]) {
          infos.push((i + 1) + "구간 상한이 " + i + "구간 상한과 같아 이 구간에는 금액이 배정되지 않습니다.");
        }
      }
      if (warns.length) {
        out.warn.hidden = false;
        out.warn.className = "note warn";
        out.warn.innerHTML = "<b>" + warns.join(" ") + "</b> 구간은 적은 금액부터 커지도록 입력해 주세요.";
      } else {
        out.warn.hidden = true;
        out.warn.innerHTML = "";
      }
      if (tierInfo) {
        if (infos.length) {
          tierInfo.hidden = false;
          tierInfo.textContent = infos.join(" ");
        } else {
          tierInfo.hidden = true;
          tierInfo.textContent = "";
        }
      }

      var r = calc({
        principal: principal,
        months: months,
        limits: limits,
        rates: rates,
        taxType: readTax(),
        compound: readCompound()
      });

      out.net.textContent = M.fmt(r.net);
      out.netSub.innerHTML = "만기 수령액 <b>" + M.fmt(r.maturity) + "원</b> · 실효 연 " + (r.effNet * 100).toFixed(2) + "% (세후)";
      out.gross.textContent = M.fmtWon(r.gross);
      out.tax.textContent = M.fmtWon(r.tax);
      out.taxDetail.textContent =
        r.taxLabel +
        (r.incomeTax ? " · 소득세 " + M.fmt(r.incomeTax) + "원" : "") +
        (r.localTax ? " + 지방소득세 " + M.fmt(r.localTax) + "원" : "") +
        (r.agriTax ? " + 농특세 " + M.fmt(r.agriTax) + "원" : "");
      out.maturity.textContent = M.fmtWon(r.maturity);
      out.effGross.textContent = (r.effGross * 100).toFixed(2) + "%";
      out.effNet.textContent = (r.effNet * 100).toFixed(2) + "%";
      out.perDay.textContent = M.fmtWon(Math.floor(r.perDay));
      out.perMonth.textContent = M.fmtWon(Math.floor(r.perMonthNet));
      out.days.textContent = r.days + "일 (" + (r.compound ? "월복리" : "일할 단리") + ")";

      // 구간별 이자 표 + 복사 텍스트용 숨김 kv 행 (활성 구간만)
      var rowsHtml = "";
      var copyHtml = "";
      for (var t = 0; t < n; t++) {
        if (r.parts[t] <= 0) continue;
        var label;
        if (t === n - 1) {
          label = n === 1 ? "예치금 전액" : M.fmt(limits[n - 2]) + "원 초과";
        } else {
          label = (t === 0 ? "0 ~ " : M.fmt(limits[t - 1]) + " ~ ") + M.fmt(limits[t]) + "원";
        }
        var share = r.gross > 0 ? (r.tierInterest[t] / r.gross) * 100 : 0;
        rowsHtml +=
          "<tr><th>" + label + "</th>" +
          "<td>" + M.fmt(r.parts[t]) + "원</td>" +
          "<td>" + (r.rates[t] * 100).toFixed(2) + "%</td>" +
          "<td>" + M.fmt(r.tierInterest[t]) + "원<small style='display:block;color:#75849c;font-weight:600;font-size:.72em'>" + share.toFixed(1) + "%</small></td></tr>";
        copyHtml +=
          '<div class="kv-row"><dt>' + (t + 1) + "구간 " + label + "</dt>" +
          "<dd>" + M.fmt(r.parts[t]) + "원 × " + (r.rates[t] * 100).toFixed(2) + "% = " + M.fmt(r.tierInterest[t]) + "원</dd></div>";
      }
      out.table.innerHTML = rowsHtml;
      if (out.tierCopy) out.tierCopy.innerHTML = copyHtml;
    }

    // 구간 추가: 이전 마지막 구간이 상한 입력칸을 갖고(비우면 0원 구간), 새 마지막 구간이 초과분을 맡습니다.
    // 새 초과분 금리는 이전 초과분 금리를 그대로 이어받아 추가 직후 결과가 바뀌지 않습니다.
    if (addBtn) {
      addBtn.addEventListener("click", function () {
        var tiers = readState();
        if (tiers.length >= MAX_TIERS) return;
        var lastRate = tiers[tiers.length - 1].rate;
        tiers[tiers.length - 1].limit = "";
        tiers.push({ limit: null, rate: lastRate });
        buildRows(tiers);
        render();
        var newLimit = $("limit" + (tiers.length - 1));
        if (newLimit) newLimit.focus();
      });
    }

    // 구간 삭제: 그 구간을 빼고 순번을 다시 매깁니다. 마지막 구간을 지우면 그 앞 구간이 초과분까지 맡습니다.
    if (tierList) {
      tierList.addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest(".tier-del") : null;
        if (!btn || btn.disabled) return;
        var tiers = readState();
        if (tiers.length <= 1) return;
        var idx = parseInt(btn.getAttribute("data-remove"), 10);
        if (isNaN(idx) || idx < 0 || idx >= tiers.length) return;
        tiers.splice(idx, 1);
        buildRows(tiers);
        render();
      });
      tierList.addEventListener("input", render);
      tierList.addEventListener("valuechange", render);
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        buildRows(DEFAULT_TIERS.map(function (t) { return { limit: t.limit, rate: t.rate }; }));
        render();
      });
    }

    [principalEl, monthsEl].forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("valuechange", render);
    });
    root.querySelectorAll('input[name="taxType"], input[name="periodType"]').forEach(function (el) {
      el.addEventListener("change", render);
    });
    M.bindChips(root, render);

    // 초기 상태(3구간) 표시 정리
    if (addBtn) {
      addBtn.disabled = false;
      addBtn.textContent = "+ 구간 추가";
    }
    render();
  });
})();
