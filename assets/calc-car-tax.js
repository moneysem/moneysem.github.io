/*!
 * 2027 자동차세 연납 할인 계산 — 지방세법 제127조·제128조, 시행령 제122조·제125조
 * - 비영업용 승용차: cc당 80원(1,000cc 이하) / 140원(1,600cc 이하) / 200원(1,600cc 초과)
 * - 전기·태양열·알코올 등 그 밖의 승용차: 연 100,000원 정액 (차령 경감 없음)
 * - 차령 경감: 차령 3년 이상 각 기분세액 = A/2 − (A/2 × 5%) × (n − 2), n은 12년 상한 (최대 50%)
 * - 지방교육세: 납부할 자동차세의 30% (지방세법 제151조)
 * - 연납 공제(2027년, 평년 365일): 1월 연세액×334/365×5% · 3월 연세액×275/365×5%
 *   6월 제2기분×5% · 9월 제2기분×92/184×5%  (이자율 5%: 시행령 제125조 제6항)
 */
(function () {
  "use strict";

  var M = null;
  var TAX_YEAR = 2027;
  var EDU_RATE = 0.30;
  var PREPAY_RATE = 0.05;
  var EV_TAX = 100000;
  var RATE_BRACKETS = [
    { upTo: 1000, rate: 80 },
    { upTo: 1600, rate: 140 },
    { upTo: Infinity, rate: 200 }
  ];
  var MONTH_INFO = {
    1: { month: 1, label: "1월", period: "1.16 ~ 2.1 (기한 특례)", days: 334, denom: 365, baseLabel: "연세액의 2.1~12.31분 (334일)" },
    3: { month: 3, label: "3월", period: "3.16 ~ 3.31", days: 275, denom: 365, baseLabel: "연세액의 4.1~12.31분 (275일)" },
    6: { month: 6, label: "6월", period: "6.16 ~ 6.30", days: 184, denom: 184, baseLabel: "제2기분 세액" },
    9: { month: 9, label: "9월", period: "9.16 ~ 9.30", days: 92, denom: 184, baseLabel: "제2기분 세액의 10.1~12.31분 (92일)" }
  };
  var MONTH_ORDER = [1, 3, 6, 9];

  function init() {
    M = window.MoneySem;
  }

  /** 배기량(cc) → cc당 세액(원) */
  function rateFor(displ) {
    for (var i = 0; i < RATE_BRACKETS.length; i++) {
      if (displ <= RATE_BRACKETS[i].upTo) return RATE_BRACKETS[i].rate;
    }
    return 200;
  }

  /** 차령(년)에 따른 경감률 (0 ~ 0.50) */
  function reductionRate(n) {
    if (!(n >= 3)) return 0;
    var nn = Math.min(12, n);
    return 0.05 * (nn - 2);
  }

  /** 각 기분 세액 = A/2 − (A/2 × 5%) × (n − 2) */
  function halfTax(A, n) {
    var half = A / 2;
    if (n >= 3) {
      var nn = Math.min(12, n);
      return Math.floor(half - half * 0.05 * (nn - 2) + 1e-6);
    }
    return Math.floor(half + 1e-6);
  }

  /** 신청 월별 공제액 (원 단위 버림) */
  function prepayDiscount(month, annual, g2) {
    if (month === 1) return Math.floor(annual * 334 / 365 * PREPAY_RATE + 1e-6);
    if (month === 3) return Math.floor(annual * 275 / 365 * PREPAY_RATE + 1e-6);
    if (month === 6) return Math.floor(g2 * PREPAY_RATE + 1e-6);
    if (month === 9) return Math.floor(g2 * 92 / 184 * PREPAY_RATE + 1e-6);
    return 0;
  }

  /**
   * @param {object} p
   *   carType: "ice" | "ev", displ(cc), regYear(최초 등록연도), half: "h1"(1~6월) | "h2"(7~12월),
   *   month: 1 | 3 | 6 | 9
   */
  function calc(p) {
    var carType = p.carType === "ev" ? "ev" : "ice";
    var displ = Math.max(0, Math.min(20000, Math.round(p.displ || 0)));
    var regYear = Math.max(1980, Math.min(TAX_YEAR, Math.round(p.regYear || TAX_YEAR)));
    var half = p.half === "h2" ? "h2" : "h1";
    var month = MONTH_ORDER.indexOf(Number(p.month)) >= 0 ? Number(p.month) : 1;

    var ccRate = 0, baseTax = 0, n1 = null, n2 = null, red1 = 0, red2 = 0, g1 = 0, g2 = 0;

    if (carType === "ev") {
      baseTax = EV_TAX;          // 그 밖의 승용자동차 정액
      g1 = Math.floor(baseTax / 2);
      g2 = baseTax - g1;
    } else {
      ccRate = rateFor(displ);
      baseTax = displ * ccRate;
      var diff = TAX_YEAR - regYear;
      if (half === "h1") {
        n1 = diff + 1;
        n2 = diff + 1;
      } else {
        n1 = diff;
        n2 = diff + 1;
      }
      n1 = Math.max(1, n1);
      n2 = Math.max(1, n2);
      red1 = reductionRate(n1);
      red2 = reductionRate(n2);
      g1 = halfTax(baseTax, n1);
      g2 = halfTax(baseTax, n2);
    }

    var annual = g1 + g2;                     // 경감 후 연간 자동차세 (본세)
    var eduNormal = Math.floor(annual * EDU_RATE + 1e-6);
    var normalTotal = annual + eduNormal;     // 연납하지 않을 때 (6월·12월 분납)

    var discount = prepayDiscount(month, annual, g2);
    var payTax = annual - discount;
    var payEdu = Math.floor(payTax * EDU_RATE + 1e-6);
    var payTotal = payTax + payEdu;
    var save = normalTotal - payTotal;
    var effRate = annual > 0 ? discount / annual : 0;

    var age = null;
    if (carType !== "ev") {
      age = {
        n1: n1, n2: n2,
        red1: red1, red2: red2,
        same: n1 === n2,
        text: half === "h1" || n1 === n2
          ? "차령 " + n1 + "년 · 경감 " + Math.round(red1 * 100) + "%"
          : "1기분 차령 " + n1 + "년(" + Math.round(red1 * 100) + "%) · 2기분 차령 " + n2 + "년(" + Math.round(red2 * 100) + "%)"
      };
    }

    // 1·3·6·9월 비교표
    var rows = MONTH_ORDER.map(function (m) {
      var d = prepayDiscount(m, annual, g2);
      var pt = annual - d;
      var pe = Math.floor(pt * EDU_RATE + 1e-6);
      var total = pt + pe;
      return {
        month: m,
        label: MONTH_INFO[m].label,
        period: MONTH_INFO[m].period,
        baseLabel: MONTH_INFO[m].baseLabel,
        discount: d,
        effRate: annual > 0 ? d / annual : 0,
        payTax: pt,
        payEdu: pe,
        payTotal: total,
        save: normalTotal - total,
        selected: m === month
      };
    });

    var info = MONTH_INFO[month];

    return {
      carType: carType,
      displ: displ,
      ccRate: ccRate,
      baseTax: baseTax,          // 경감 전 자동차세
      g1: g1, g2: g2,
      annual: annual,            // 경감 후 자동차세(본세)
      eduNormal: eduNormal,
      normalTotal: normalTotal,
      month: month,
      monthLabel: info.label,
      period: info.period,
      baseLabel: info.baseLabel,
      days: info.days,
      discount: discount,
      effRate: effRate,
      payTax: payTax,
      payEdu: payEdu,
      payTotal: payTotal,
      save: save,
      age: age,
      rows: rows
    };
  }

  document.addEventListener("DOMContentLoaded", function () {
    var root = document.getElementById("carTaxCalc");
    if (!root) return;
    init();

    var $ = function (id) { return document.getElementById(id); };
    var displEl = $("cDispl"), yearEl = $("cYear"), halfEl = $("cHalf");

    var out = {
      save: $("cSave"), saveSub: $("cSaveSub"), warn: $("cWarn"),
      monthNote: $("cMonthNote"),
      baseTax: $("cBaseTax"), age: $("cAge"), annual: $("cAnnual"), eduNormal: $("cEduNormal"),
      normalTotal: $("cNormalTotal"),
      discount: $("cDiscount"), effRate: $("cEffRate"), payTax: $("cPayTax"), payEdu: $("cPayEdu"),
      payTotal: $("cPayTotal"),
      tableBody: $("cTableBody")
    };

    function radioVal(name) {
      var el = root.querySelector('input[name="' + name + '"]:checked');
      return el ? el.value : "";
    }

    function pct(r) {
      return (r * 100).toFixed(2) + "%";
    }

    function render() {
      var carType = radioVal("carType") === "ev" ? "ev" : "ice";
      var displ = M.val(displEl);
      var regYear = parseInt(yearEl.value, 10) || TAX_YEAR;
      var half = halfEl.value === "h2" ? "h2" : "h1";
      var month = parseInt(radioVal("prepayMonth"), 10) || 1;

      var r = calc({ carType: carType, displ: displ, regYear: regYear, half: half, month: month });

      // 경고·안내
      var warns = [];
      if (carType === "ice" && r.displ <= 0) warns.push("배기량(cc)을 입력하면 자동차세를 계산합니다.");
      if (carType === "ev") warns.push("전기·수소차(그 밖의 승용자동차)는 배기량과 관계없이 연 100,000원 정액이며 차령 경감이 적용되지 않습니다. 일부 지자체는 연세액이 10만 원 이하인 차량의 6·9월 연납을 받지 않으므로 1월·3월 신청이 안전합니다.");
      if (carType === "ice" && half === "h2" && r.age && r.age.n1 !== r.age.n2) warns.push("7~12월 등록 차량은 제1기분과 제2기분의 차령이 달라 세액이 조금씩 다릅니다(시행령 제122조 제2항). 계산에 반영했습니다.");
      if (warns.length) {
        out.warn.hidden = false;
        out.warn.innerHTML = "<b>참고</b> " + warns.join(" ");
      } else {
        out.warn.hidden = true;
      }

      out.monthNote.textContent = r.monthLabel + " 신청 (" + r.period + ") · 공제 대상: " + r.baseLabel;

      out.save.textContent = M.fmt(r.save);
      out.saveSub.innerHTML = "연납 안 할 때 <b>" + M.fmtWon(r.normalTotal) + "</b> → " + r.monthLabel + " 연납 <b>" + M.fmtWon(r.payTotal) + "</b>";

      out.baseTax.textContent = r.carType === "ev" ? "100,000원 (정액)" : M.fmtWon(r.baseTax) + " (" + M.fmt(r.displ) + "cc × " + r.ccRate + "원)";
      out.age.textContent = r.age ? r.age.text : "정액 (차령 경감 없음)";
      out.annual.textContent = M.fmtWon(r.annual);
      out.eduNormal.textContent = M.fmtWon(r.eduNormal);
      out.normalTotal.textContent = M.fmtWon(r.normalTotal);
      out.discount.textContent = M.fmtWon(r.discount);
      out.effRate.textContent = pct(r.effRate) + " (연세액 대비)";
      out.payTax.textContent = M.fmtWon(r.payTax);
      out.payEdu.textContent = M.fmtWon(r.payEdu);
      out.payTotal.textContent = M.fmtWon(r.payTotal);

      // 비교표
      if (out.tableBody) {
        out.tableBody.innerHTML = r.rows.map(function (row) {
          return '<tr' + (row.selected ? ' class="own"' : '') + '>' +
            '<th scope="row">' + row.label + '</th>' +
            '<td>' + M.fmt(row.discount) + '원</td>' +
            '<td>' + pct(row.effRate) + '</td>' +
            '<td>' + M.fmt(row.payTotal) + '원</td>' +
            '<td>' + M.fmt(row.save) + '원</td>' +
            '</tr>';
        }).join("");
      }
    }

    [displEl, yearEl, halfEl].forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("change", render);
      el.addEventListener("valuechange", render);
    });
    root.querySelectorAll('input[type="radio"]').forEach(function (el) {
      el.addEventListener("change", render);
    });
    M.bindChips(root, render);
    render();
  });

  window.MoneyCalcCarTax = {
    calc: calc,
    rateFor: rateFor,
    reductionRate: reductionRate,
    halfTax: halfTax,
    prepayDiscount: prepayDiscount,
    TAX_YEAR: TAX_YEAR,
    PREPAY_RATE: PREPAY_RATE,
    EV_TAX: EV_TAX,
    EDU_RATE: EDU_RATE,
    MONTH_ORDER: MONTH_ORDER
  };
})();
