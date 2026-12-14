/*!
 * 퇴직금 계산 — 2026년 기준
 * 퇴직금 = 1일 평균임금 × 30일 × (재직일수 ÷ 365)  [근로자퇴직급여 보장법 제8조]
 * 퇴직소득세 = 근속연수공제 → 환산급여 → 환산급여공제 → 기본세율 → 연분연승  [소득세법 제48조]
 */
(function () {
  "use strict";

  var M = null;
  var DAY = 86400000;

  function init() {
    M = window.MoneySem;
  }

  function parseDate(str) {
    if (!str) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  }

  function addMonthsUTC(ts, n) {
    var d = new Date(ts);
    var y = d.getUTCFullYear();
    var mo = d.getUTCMonth() + n;
    var day = d.getUTCDate();
    var target = new Date(Date.UTC(y, mo, 1));
    var lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    return Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, lastDay));
  }

  /** 기본세율(소득세법 제55조) — 누진공제 방식 */
  function basicTax(base) {
    if (base <= 0) return 0;
    var brackets = [
      [14000000, 0.06, 0],
      [50000000, 0.15, 1260000],
      [88000000, 0.24, 5760000],
      [150000000, 0.35, 15440000],
      [300000000, 0.38, 19940000],
      [500000000, 0.40, 25940000],
      [1000000000, 0.42, 35940000],
      [Infinity, 0.45, 65940000]
    ];
    for (var i = 0; i < brackets.length; i++) {
      if (base <= brackets[i][0]) {
        return Math.max(0, base * brackets[i][1] - brackets[i][2]);
      }
    }
    return 0;
  }

  /** 근속연수공제 (2023.1.1 이후 퇴직분) */
  function serviceDeduction(years) {
    var y = Math.max(1, years);
    if (y <= 5) return 1000000 * y;
    if (y <= 10) return 5000000 + 2000000 * (y - 5);
    if (y <= 20) return 15000000 + 2500000 * (y - 10);
    return 40000000 + 3000000 * (y - 20);
  }

  /** 환산급여공제 */
  function convertedDeduction(converted) {
    if (converted <= 8000000) return converted;
    if (converted <= 70000000) return 8000000 + (converted - 8000000) * 0.6;
    if (converted <= 100000000) return 45200000 + (converted - 70000000) * 0.55;
    if (converted <= 300000000) return 61700000 + (converted - 100000000) * 0.45;
    return 151700000 + (converted - 300000000) * 0.35;
  }

  /** 재직 기간의 근속연수(년, 1년 미만은 1년으로) */
  function serviceYears(hire, leave) {
    var d = new Date(hire);
    var y = 0;
    while (addMonthsUTC(hire, (y + 1) * 12) <= leave) y++;
    var restStart = addMonthsUTC(hire, y * 12);
    var months = 0;
    while (addMonthsUTC(restStart, months + 1) <= leave) months++;
    var restAfter = addMonthsUTC(restStart, months);
    var days = Math.floor((leave - restAfter) / DAY);
    var totalMonths = y * 12 + months + (days > 0 ? 1 : 0);
    return Math.max(1, Math.ceil(totalMonths / 12));
  }

  /**
   * @param {object} p hire, leave (YYYY-MM-DD), pay3(3개월 급여 합계), bonus(연간 상여), leavePay(연차수당)
   */
  function calc(p) {
    if (!M) init();
    var hire = parseDate(p.hire);
    var leave = parseDate(p.leave);
    var pay3 = Math.max(0, p.pay3 || 0);
    var bonus = Math.max(0, p.bonus || 0);
    var leavePay = Math.max(0, p.leavePay || 0);

    if (!hire || !leave || leave <= hire) {
      return { error: "dates" };
    }

    var workDays = Math.floor((leave - hire) / DAY) + 1; // 입사일~퇴사일(마지막 근무일) 포함
    // 평균임금 산정기간 = 퇴직일(마지막 근무일의 다음 날) 이전 3개월을 민법 제160조에 따라 역산
    // 예) 마지막 근무일 12.30 → 퇴직일 12.31 → 산정기간 9.30~12.30 (고용노동부 기준)
    var retireDay = leave + DAY;
    var start3 = addMonthsUTC(retireDay, -3);
    var end3 = leave;
    var days3 = Math.floor((end3 - start3) / DAY) + 1;

    var payTotal3 = pay3 + bonus * (3 / 12) + leavePay * (3 / 12);
    var avgDaily = days3 > 0 ? payTotal3 / days3 : 0;
    var years = serviceYears(hire, leave);
    var underYear = workDays < 365;

    var severance = underYear ? 0 : Math.floor(avgDaily * 30 * (workDays / 365));

    // 퇴직소득세
    var svcDed = Math.min(severance, serviceDeduction(years));
    var converted = years > 0 ? ((severance - svcDed) / years) * 12 : 0;
    var convDed = convertedDeduction(Math.max(0, converted));
    var taxBase = Math.max(0, converted - convDed);
    var convertedTax = basicTax(taxBase);
    var incomeTax = Math.floor((convertedTax / 12) * years / 10) * 10;
    if (incomeTax < 1000) incomeTax = 0;
    var localTax = Math.floor((incomeTax * 0.1) / 10) * 10;
    var totalTax = incomeTax + localTax;

    return {
      hire: p.hire,
      leave: p.leave,
      workDays: workDays,
      days3: days3,
      payTotal3: payTotal3,
      avgDaily: avgDaily,
      years: years,
      underYear: underYear,
      severance: severance,
      serviceDeduction: svcDed,
      converted: converted,
      convertedDeduction: convDed,
      taxBase: taxBase,
      incomeTax: incomeTax,
      localTax: localTax,
      totalTax: totalTax,
      net: Math.max(0, severance - totalTax)
    };
  }

  window.MoneyCalcSeverance = { calc: calc, basicTax: basicTax, serviceDeduction: serviceDeduction, convertedDeduction: convertedDeduction, serviceYears: serviceYears };

  document.addEventListener("DOMContentLoaded", function () {
    var root = document.getElementById("severanceCalc");
    if (!root) return;
    init();

    var $ = function (id) { return document.getElementById(id); };
    var hireEl = $("hireDate");
    var leaveEl = $("leaveDate");
    var pay3El = $("pay3");
    var bonusEl = $("bonus");
    var leavePayEl = $("leavePay");

    // 기본 날짜: 오늘 / 오늘 - 5년
    if (hireEl && !hireEl.value) {
      var t = new Date();
      var today = t.toISOString().slice(0, 10);
      var past = new Date(t.getTime());
      past.setFullYear(past.getFullYear() - 5);
      hireEl.value = past.toISOString().slice(0, 10);
      if (leaveEl && !leaveEl.value) leaveEl.value = today;
    }

    var out = {
      net: $("vNet"),
      netSub: $("vNetSub"),
      severance: $("vSeverance"),
      tax: $("vTax"),
      workDays: $("vWorkDays"),
      years: $("vYears"),
      avgDaily: $("vAvgDaily"),
      payTotal3: $("vPayTotal3"),
      days3: $("vDays3"),
      svcDed: $("vSvcDed"),
      converted: $("vConverted"),
      convDed: $("vConvDed"),
      taxBase: $("vTaxBase"),
      incomeTax: $("vIncomeTax"),
      localTax: $("vLocalTax"),
      warn: $("vWarn")
    };

    function render() {
      var r = calc({
        hire: hireEl.value,
        leave: leaveEl.value,
        pay3: M.val(pay3El),
        bonus: M.val(bonusEl),
        leavePay: M.val(leavePayEl)
      });

      if (r.error) {
        out.warn.hidden = false;
        out.warn.innerHTML = "<b>날짜를 확인해 주세요.</b> 퇴사일이 입사일보다 뒤여야 합니다.";
        out.net.textContent = "0";
        return;
      }

      out.warn.hidden = !r.underYear;
      if (r.underYear) {
        out.warn.innerHTML = "<b>재직 1년 미만입니다.</b> 근로자퇴직급여 보장법상 계속근로기간이 1년 미만이면 법정 퇴직금 지급 대상이 아닙니다(사규에 따라 지급할 수 있습니다).";
      }

      out.net.textContent = M.fmt(r.net);
      out.netSub.innerHTML = "퇴직금 <b>" + M.fmt(r.severance) + "원</b> − 세금 " + M.fmt(r.totalTax) + "원";
      out.severance.textContent = M.fmtWon(r.severance);
      out.tax.textContent = M.fmtWon(r.totalTax);
      out.workDays.textContent = M.fmt(r.workDays) + "일";
      out.years.textContent = r.years + "년";
      out.avgDaily.textContent = M.fmtWon(Math.floor(r.avgDaily));
      out.payTotal3.textContent = M.fmtWon(r.payTotal3);
      out.days3.textContent = r.days3 + "일";
      out.svcDed.textContent = M.fmtWon(r.serviceDeduction);
      out.converted.textContent = M.fmtWon(r.converted);
      out.convDed.textContent = M.fmtWon(r.convertedDeduction);
      out.taxBase.textContent = M.fmtWon(r.taxBase);
      out.incomeTax.textContent = M.fmtWon(r.incomeTax);
      out.localTax.textContent = M.fmtWon(r.localTax);
    }

    [hireEl, leaveEl, pay3El, bonusEl, leavePayEl].forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("change", render);
      el.addEventListener("valuechange", render);
    });
    M.bindChips(root, render);
    render();
  });
})();
