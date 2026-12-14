/*!
 * 대출 이자 계산 — 원리금균등 / 원금균등 / 만기일시
 */
(function () {
  "use strict";

  var M = null;

  function init() {
    M = window.MoneySem;
  }

  function round2(v) {
    return Math.round(v * 100) / 100;
  }

  /**
   * @param {object} p amount(원), annualRate(%), months, method
   */
  function calc(p) {
    if (!M) init();
    var amount = Math.max(0, p.amount || 0);
    var months = Math.max(1, Math.round(p.months || 0));
    var annual = Math.max(0, p.annualRate || 0) / 100;
    var r = annual / 12;
    var method = p.method || "equal";
    var schedule = [];
    var totalInterest = 0;
    var totalPrincipal = 0;
    var first = 0;
    var balance = amount;
    var i;

    if (amount <= 0) {
      return { amount: 0, months: months, first: 0, avg: 0, totalInterest: 0, total: 0, schedule: [], maxPayment: 0, interestShare: 0, method: method };
    }

    if (method === "equal") {
      var pmt = r === 0 ? amount / months : (amount * r) / (1 - Math.pow(1 + r, -months));
      for (i = 1; i <= months; i++) {
        var interest = balance * r;
        var principal = pmt - interest;
        if (i === months) principal = balance;
        var pay = principal + interest;
        if (i === months) pay = balance + interest;
        balance = Math.max(0, balance - principal);
        totalInterest += interest;
        totalPrincipal += principal;
        schedule.push({ n: i, payment: pay, principal: principal, interest: interest, balance: balance });
      }
      first = schedule[0].payment;
    } else if (method === "principal") {
      var perPrincipal = amount / months;
      for (i = 1; i <= months; i++) {
        var int2 = balance * r;
        var prin2 = i === months ? balance : perPrincipal;
        var pay2 = prin2 + int2;
        balance = Math.max(0, balance - prin2);
        totalInterest += int2;
        totalPrincipal += prin2;
        schedule.push({ n: i, payment: pay2, principal: prin2, interest: int2, balance: balance });
      }
      first = schedule[0].payment;
    } else {
      // 만기일시
      for (i = 1; i <= months; i++) {
        var int3 = amount * r;
        var prin3 = i === months ? amount : 0;
        var pay3 = int3 + prin3;
        balance = i === months ? 0 : amount;
        totalInterest += int3;
        totalPrincipal += prin3;
        schedule.push({ n: i, payment: pay3, principal: prin3, interest: int3, balance: balance });
      }
      first = schedule[0].payment;
    }

    var total = totalPrincipal + totalInterest;
    var maxPayment = Math.max.apply(null, schedule.map(function (s) { return s.payment; }));

    return {
      amount: amount,
      months: months,
      annualRate: p.annualRate || 0,
      method: method,
      first: first,
      avg: total / months,
      totalInterest: totalInterest,
      totalPrincipal: totalPrincipal,
      total: total,
      maxPayment: maxPayment,
      interestShare: total > 0 ? totalInterest / total : 0,
      schedule: schedule
    };
  }

  window.MoneyCalcLoan = { calc: calc };

  document.addEventListener("DOMContentLoaded", function () {
    var root = document.getElementById("loanCalc");
    if (!root) return;
    init();

    var $ = function (id) { return document.getElementById(id); };
    var amountEl = $("amount");
    var rateEl = $("rate");
    var termEl = $("term");
    var unitEl = $("termUnit");
    var yearlyBody = $("yearlyBody");
    var monthlyBody = $("monthlyBody");
    var monthlyWrap = $("monthlyWrap");
    var toggleBtn = $("toggleSchedule");

    var out = {
      first: $("lFirst"),
      firstLabel: $("lFirstLabel"),
      firstSub: $("lFirstSub"),
      total: $("lTotal"),
      interest: $("lInterest"),
      principal: $("lPrincipal"),
      avg: $("lAvg"),
      months: $("lMonths"),
      bar: $("lBar"),
      note: $("lNote")
    };

    function readMethod() {
      var el = root.querySelector('input[name="method"]:checked');
      return el ? el.value : "equal";
    }

    function render() {
      var amount = M.val(amountEl, "man");
      var annualRate = M.parseNum(rateEl.value);
      var termVal = M.parseNum(termEl.value);
      var unit = unitEl.value;
      var months = unit === "year" ? Math.round(termVal * 12) : Math.round(termVal);
      months = M.clamp(months, 1, 600);

      var r = calc({ amount: amount, annualRate: annualRate, months: months, method: readMethod() });

      out.first.textContent = M.fmt(r.first);
      out.firstLabel.textContent = r.method === "equal" ? "매월 상환액" : r.method === "principal" ? "첫 회 상환액" : "매월 이자";
      out.firstSub.innerHTML =
        "총 상환액 <b>" + M.fmt(r.total) + "원</b> · 총 이자 " + M.fmt(r.totalInterest) + "원";
      out.total.textContent = M.fmtWon(r.total);
      out.interest.textContent = M.fmtWon(r.totalInterest);
      out.principal.textContent = M.fmtWon(r.totalPrincipal);
      out.avg.textContent = M.fmtWon(r.avg);
      out.months.textContent = r.months + "개월 (" + (r.months / 12).toFixed(1) + "년) · 연 " + (r.annualRate || 0).toFixed(2) + "%";

      var share = r.interestShare * 100;
      out.bar.innerHTML =
        '<span class="b2" style="width:' + (100 - share).toFixed(1) + '%"></span>' +
        '<span class="b1" style="width:' + share.toFixed(1) + '%"></span>';

      if (r.method === "equal") {
        out.note.textContent = "원리금균등은 매달 같은 금액을 내고, 초기에는 이자 비중이 큽니다. 총 이자 " + M.fmt(r.totalInterest) + "원으로 원금의 " + share.toFixed(1) + "%입니다.";
      } else if (r.method === "principal") {
        out.note.textContent = "원금균등은 매달 원금을 같게 나눠 내므로 상환액이 매달 줄어듭니다. 첫 회 " + M.fmt(r.first) + "원 → 마지막 회 " + M.fmt(r.schedule[r.schedule.length - 1].payment) + "원, 총 이자는 원리금균등보다 적습니다.";
      } else {
        out.note.textContent = "만기일시는 매달 이자만 내다가 만기에 원금을 한꺼번에 갚습니다. 총 이자 " + M.fmt(r.totalInterest) + "원으로 세 방식 중 가장 많습니다.";
      }

      // 연차별 요약
      var years = Math.ceil(r.months / 12);
      var rows = "";
      for (var y = 0; y < years; y++) {
        var slice = r.schedule.slice(y * 12, y * 12 + 12);
        var p = 0, it = 0, pay = 0;
        slice.forEach(function (s) { p += s.principal; it += s.interest; pay += s.payment; });
        rows +=
          "<tr><th>" + (y + 1) + "년차</th><td>" + M.fmt(p) + "</td><td>" + M.fmt(it) + "</td><td>" + M.fmt(pay) + "</td><td>" + M.fmt(slice[slice.length - 1].balance) + "</td></tr>";
      }
      yearlyBody.innerHTML = rows;

      var mRows = "";
      r.schedule.forEach(function (s) {
        mRows +=
          "<tr><th>" + s.n + "회</th><td>" + M.fmt(s.payment) + "</td><td>" + M.fmt(s.principal) + "</td><td>" + M.fmt(s.interest) + "</td><td>" + M.fmt(s.balance) + "</td></tr>";
      });
      monthlyBody.innerHTML = mRows;
    }

    [amountEl, rateEl, termEl].forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("valuechange", render);
    });
    unitEl.addEventListener("change", render);
    root.querySelectorAll('input[name="method"]').forEach(function (el) {
      el.addEventListener("change", render);
    });
    if (toggleBtn) {
      toggleBtn.addEventListener("click", function () {
        var open = monthlyWrap.hidden;
        monthlyWrap.hidden = !open;
        toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
        toggleBtn.textContent = open ? "월별 상환 내역 접기" : "월별 상환 내역 모두 보기";
      });
    }
    M.bindChips(root, render);
    render();
  });
})();
