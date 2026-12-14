/*!
 * 파킹통장·예적금 세후 이자 계산 — 2026년 기준
 * 구간별 차등금리(최대 3구간), 일할 단리 / 월복리
 * 이자소득세 15.4% · 조합등예탁금 1.4%·5.9%(2026년 가입분) · 비과세
 */
(function () {
  "use strict";

  var M = null;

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

  /** 원금을 구간별로 나눕니다. limits: [1구간 상한, 2구간 상한] (원) */
  function split(principal, limits) {
    var l1 = Math.max(0, limits[0] || 0);
    var l2 = Math.max(l1, limits[1] || 0);
    var t1 = Math.min(principal, l1);
    var t2 = Math.min(Math.max(principal - l1, 0), l2 - l1);
    var t3 = Math.max(principal - l2, 0);
    return [t1, t2, t3];
  }

  /**
   * @param {object} p principal, months, limits[2], rates[3], taxType, compound(boolean)
   */
  function calc(p) {
    if (!M) init();
    var principal = Math.max(0, p.principal || 0);
    var months = Math.max(0, p.months || 0);
    var rates = (p.rates || [0, 0, 0]).map(function (r) {
      return Math.max(0, Math.min(30, r || 0)) / 100;
    });
    var taxKey = TAX[p.taxType] ? p.taxType : "general";
    var taxDef = TAX[taxKey];
    var parts = split(principal, p.limits || [0, 0]);
    var days = Math.round((months * 365) / 12);

    var tierInterest = [0, 0, 0];
    var gross = 0;

    if (p.compound) {
      // 월복리: 매월 말 잔액에 구간별 금리를 1/12씩 적용하고 이자를 원금에 더함
      var balance = principal;
      var wholeMonths = Math.floor(months);
      var frac = months - wholeMonths;
      for (var m = 0; m < wholeMonths; m++) {
        var portion = split(balance, p.limits || [0, 0]);
        var add = 0;
        for (var i = 0; i < 3; i++) {
          var it = portion[i] * rates[i] / 12;
          tierInterest[i] += it;
          add += it;
        }
        balance += add;
      }
      if (frac > 0) {
        var portion2 = split(balance, p.limits || [0, 0]);
        for (var j = 0; j < 3; j++) {
          var it2 = portion2[j] * rates[j] * frac / 12;
          tierInterest[j] += it2;
        }
        balance += (portion2[0] * rates[0] + portion2[1] * rates[1] + portion2[2] * rates[2]) * frac / 12;
      }
      gross = tierInterest[0] + tierInterest[1] + tierInterest[2];
      principal = principal;
    } else {
      // 일할 단리: 구간별 금액 × 연이율 × 일수 ÷ 365
      for (var k = 0; k < 3; k++) {
        tierInterest[k] = parts[k] * rates[k] * (days / 365);
        gross += tierInterest[k];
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
      parts: parts,
      rates: rates,
      tierInterest: tierInterest.map(function (v) { return Math.floor(v); }),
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

  window.MoneyCalcParking = { calc: calc, split: split };

  document.addEventListener("DOMContentLoaded", function () {
    var root = document.getElementById("parkingCalc");
    if (!root) return;
    init();

    var $ = function (id) { return document.getElementById(id); };
    var principalEl = $("principal");
    var monthsEl = $("months");
    var l1El = $("limit1");
    var r1El = $("rate1");
    var l2El = $("limit2");
    var r2El = $("rate2");
    var r3El = $("rate3");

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

    function render() {
      var principal = M.val(principalEl, "man");
      var months = M.parseNum(monthsEl.value);
      var l1 = M.val(l1El, "man");
      var l2 = M.val(l2El, "man");
      var rates = [M.parseNum(r1El.value), M.parseNum(r2El.value), M.parseNum(r3El.value)];

      if (l2 > 0 && l1 > l2) {
        out.warn.hidden = false;
        out.warn.innerHTML = "<b>1구간 상한이 2구간 상한보다 큽니다.</b> 구간은 적은 금액부터 커지도록 입력해 주세요.";
      } else {
        out.warn.hidden = true;
      }

      var r = calc({
        principal: principal,
        months: months,
        limits: [l1, l2],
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

      var labels = [
        l1 > 0 ? "0 ~ " + M.fmt(l1) + "원" : null,
        l2 > l1 ? M.fmt(l1) + " ~ " + M.fmt(l2) + "원" : null,
        " " + M.fmt(l2) + "원 초과"
      ];
      var shown = [
        [r.parts[0], r.rates[0]],
        [r.parts[1], r.rates[1]],
        [r.parts[2], r.rates[2]]
      ];
      var rows = "";
      for (var i = 0; i < 3; i++) {
        if (shown[i][0] <= 0) continue;
        var share = r.gross > 0 ? (r.tierInterest[i] / r.gross) * 100 : 0;
        rows +=
          "<tr><th>" + (i === 0 ? "0 ~ " + M.fmt(l1) + "원" : i === 1 ? M.fmt(l1) + " ~ " + M.fmt(l2) + "원" : M.fmt(l2) + "원 초과") + "</th>" +
          "<td>" + M.fmt(shown[i][0]) + "원</td>" +
          "<td>" + (shown[i][1] * 100).toFixed(2) + "%</td>" +
          "<td>" + M.fmt(r.tierInterest[i]) + "원<small style='display:block;color:#75849c;font-weight:600;font-size:.72em'>" + share.toFixed(1) + "%</small></td></tr>";
      }
      out.table.innerHTML = rows;
    }

    [principalEl, monthsEl, l1El, l2El, r1El, r2El, r3El].forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("valuechange", render);
    });
    root.querySelectorAll('input[name="taxType"], input[name="periodType"]').forEach(function (el) {
      el.addEventListener("change", render);
    });
    M.bindChips(root, render);
    render();
  });
})();
