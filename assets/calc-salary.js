/*!
 * 연봉 실수령액 계산 — 2026년 기준
 * 국민연금 4.75% / 건강보험 3.595% / 장기요양 건강보험료의 13.14% / 고용보험 0.9%
 * 소득세는 「소득세법 시행령」 별표 2 근로소득 간이세액표(2026.2.27. 개정) 원문 사용
 */
(function () {
  "use strict";

  var M = null;
  var WT = null;

  var RATES = {
    pension: 0.0475,
    health: 0.03595,
    careOfHealth: 0.1314,
    employment: 0.009
  };
  // 2026.7.1 ~ 2027.6.30 기준소득월액 하한·상한
  var PENSION_MIN = 410000;
  var PENSION_MAX = 6590000;
  // 2026년 건강보험료 월 상·하한(근로자 부담분 = 총액의 50%)
  var HEALTH_MIN = 10080;
  var HEALTH_MAX = 4591740;

  function init() {
    M = window.MoneySem;
    WT = window.WITHHOLDING_2026;
  }

  /** 간이세액표 조회: 과세 월급여(원)와 공제대상가족수 → 소득세(원) */
  function tableTax(monthly, family) {
    if (!WT || monthly <= 0) return 0;
    var n = Math.max(1, Math.min(11, Math.round(family || 1)));
    var idx = n - 1;

    // 1,000만원 이상: 별표 2의 「10,000천원인 경우의 해당 세액」과 초과 구간 계산식
    if (monthly >= 10000000) {
      var base = WT.at10m[idx];
      // 표의 마지막 행은 9,980천원 이상 10,000천원 미만이라, 딱 10,000천원은 별표 2가 따로 적은
      // 「10,000천원」 금액을 그대로 씁니다.
      if (monthly === 10000000) return base;
      var k = monthly / 1000; // 천원 단위
      var bands = WT.above;
      for (var i = 0; i < bands.length; i++) {
        var b = bands[i];
        if (k <= b.upTo) {
          var over = (k - b.from) * 1000;
          return Math.floor(base + b.add + over * b.factor * b.rate + b.plus);
        }
      }
      return base;
    }

    // 1,000만원 이하: 표 구간 [하한, 상한)
    var rows = WT.rows.split(";");
    var lo = 770; // 첫 구간 하한(천원)
    if (monthly < lo * 1000) return 0;
    var left = 0;
    var right = rows.length - 1;
    var found = null;
    while (left <= right) {
      var mid = (left + right) >> 1;
      var sep = rows[mid].indexOf(":");
      var lower = parseInt(rows[mid].slice(0, sep), 10);
      if (lower * 1000 <= monthly) {
        found = rows[mid];
        left = mid + 1;
      } else {
        right = mid - 1;
      }
    }
    if (!found) return 0;
    var parts = found.split(":")[1].split(",");
    return parseInt(parts[idx], 10) || 0;
  }

  /** 8~20세 자녀 수에 따른 추가 공제 */
  function childCredit(children) {
    var c = Math.max(0, Math.round(children || 0));
    if (c === 0) return 0;
    if (c === 1) return 20830;
    if (c === 2) return 45830;
    return 45830 + (c - 2) * 33330;
  }

  /**
   * @param {object} p annual(원), nontaxable(월 원), family(공제대상가족수), children(8~20세 자녀수)
   */
  function calc(p) {
    if (!M) init();
    var annual = Math.max(0, p.annual || 0);
    var nontaxable = Math.max(0, Math.min(p.nontaxable || 0, annual / 12));
    var family = Math.max(1, Math.min(12, Math.round(p.family || 1)));
    var children = Math.max(0, Math.round(p.children || 0));

    var monthlyGross = annual / 12;
    var taxable = Math.max(0, monthlyGross - nontaxable);

    // 국민연금: 기준소득월액(천원 미만 절사) × 4.75%, 10원 미만 절사
    var pensionBase = M.clamp(Math.floor(taxable / 1000) * 1000, PENSION_MIN, PENSION_MAX);
    var pension = M.trunc10(pensionBase * RATES.pension);

    // 건강보험: 보수월액 × 3.595% (상·하한), 10원 미만 절사
    var health = M.trunc10(M.clamp(taxable * RATES.health, HEALTH_MIN, HEALTH_MAX));
    var care = M.trunc10(health * RATES.careOfHealth);
    var employment = M.trunc10(taxable * RATES.employment);

    var incomeTax = Math.max(0, tableTax(taxable, family) - childCredit(children));
    if (incomeTax < 1000) incomeTax = 0; // 소액부징수(소득세법 제86조)
    var localTax = M.trunc10(incomeTax * 0.1);

    var deduction = pension + health + care + employment + incomeTax + localTax;
    // 실제 급여 지급 관행대로 원 미만 절사
    var net = Math.max(0, Math.floor(monthlyGross - deduction));

    return {
      annual: annual,
      monthlyGross: monthlyGross,
      nontaxable: nontaxable,
      taxable: taxable,
      family: family,
      children: children,
      pensionBase: pensionBase,
      pension: pension,
      health: health,
      care: care,
      employment: employment,
      incomeTax: incomeTax,
      localTax: localTax,
      deduction: deduction,
      net: net,
      netRate: monthlyGross > 0 ? net / monthlyGross : 0,
      annualNet: net * 12,
      annualTax: (incomeTax + localTax) * 12,
      annualInsurance: (pension + health + care + employment) * 12
    };
  }

  window.MoneyCalcSalary = { calc: calc, tableTax: tableTax, childCredit: childCredit, RATES: RATES };

  // ---------- 페이지 바인딩 ----------
  document.addEventListener("DOMContentLoaded", function () {
    var root = document.getElementById("salaryCalc");
    if (!root) return;
    init();

    var $ = function (id) { return document.getElementById(id); };
    var annualEl = $("annual");
    var nontaxEl = $("nontaxable");
    var familyEl = $("family");
    var childEl = $("children");
    var out = {
      net: $("sNet"),
      netSub: $("sNetSub"),
      gross: $("sGross"),
      taxable: $("sTaxable"),
      pension: $("sPension"),
      health: $("sHealth"),
      care: $("sCare"),
      employment: $("sEmployment"),
      incomeTax: $("sIncomeTax"),
      localTax: $("sLocalTax"),
      deduction: $("sDeduction"),
      annualNet: $("sAnnualNet"),
      annualTax: $("sAnnualTax"),
      annualIns: $("sAnnualIns"),
      rateBar: $("sBar"),
      warn: $("sWarn"),
      table: $("sTable")
    };

    function render() {
      var annualMan = M.val(annualEl, "man");
      var r = calc({
        annual: annualMan,
        nontaxable: M.val(nontaxEl) || 0,
        family: parseInt(familyEl.value, 10) || 1,
        children: parseInt(childEl.value, 10) || 0
      });

      out.net.textContent = M.fmt(r.net);
      out.netSub.innerHTML = "연봉 " + M.fmt(r.annual) + "원 · 공제 " + M.fmt(r.deduction) + "원 · 실수령률 <b>" + (r.netRate * 100).toFixed(1) + "%</b>";
      out.gross.textContent = M.fmtWon(r.monthlyGross);
      out.taxable.textContent = M.fmtWon(r.taxable);
      out.pension.textContent = M.fmtWon(r.pension);
      out.health.textContent = M.fmtWon(r.health);
      out.care.textContent = M.fmtWon(r.care);
      out.employment.textContent = M.fmtWon(r.employment);
      out.incomeTax.textContent = M.fmtWon(r.incomeTax);
      out.localTax.textContent = M.fmtWon(r.localTax);
      out.deduction.textContent = M.fmtWon(r.deduction);
      out.annualNet.textContent = M.fmtWon(r.annualNet);
      out.annualTax.textContent = M.fmtWon(r.annualTax);
      out.annualIns.textContent = M.fmtWon(r.annualInsurance);

      var pctIn = r.monthlyGross > 0 ? (r.deduction / r.monthlyGross) * 100 : 0;
      out.rateBar.innerHTML =
        '<span class="b1" style="width:' + pctIn.toFixed(1) + '%"></span>' +
        '<span class="b2" style="width:' + (100 - pctIn).toFixed(1) + '%"></span>';

      if (r.taxable <= 0) {
        out.warn.hidden = false;
        out.warn.innerHTML = "<b>입력값을 확인하세요.</b> 비과세액이 월 급여보다 큽니다.";
      } else if (annualMan > 0 && r.incomeTax === 0) {
        out.warn.hidden = false;
        out.warn.innerHTML = "<b>소득세 0원 구간입니다.</b> 공제대상가족 " + r.family + "명 기준 간이세액표상 소득세가 없습니다.";
      } else {
        out.warn.hidden = true;
      }

      out.table.innerHTML = "";
    }

    [annualEl, nontaxEl].forEach(function (el) {
      if (el) el.addEventListener("input", render);
      if (el) el.addEventListener("valuechange", render);
    });
    [familyEl, childEl].forEach(function (el) {
      if (el) el.addEventListener("change", render);
    });
    M.bindChips(root, render);
    render();
  });
})();
