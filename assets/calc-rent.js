/*!
 * 월세 세액공제 계산 — 2026년 귀속 기준
 * 조세특례제한법 제95조의2 · 시행령 제95조
 * 총급여 5,500만 이하(종합소득 4,500만 이하) 17% / 8,000만 이하(종합소득 7,000만 이하) 15%
 * 연간 월세 1,000만 원 한도 · 지방소득세 10% 동반 감소
 */
(function () {
  "use strict";

  var M = null;
  var RENT_LIMIT = 10000000;       // 연간 월세 공제 한도
  var GROSS_MAX = 80000000;        // 총급여 요건
  var OTHER_MAX = 70000000;        // 종합소득금액 요건
  var GROSS_HIGH = 55000000;       // 17% 구간 상한 (총급여)
  var OTHER_HIGH = 45000000;       // 17% 구간 상한 (종합소득)

  function init() {
    M = window.MoneySem;
  }

  /** 공제율 판정 */
  function judgeRate(gross, other) {
    if (gross > GROSS_MAX) return { rate: 0, band: "excluded", reason: "gross" };
    if (other > OTHER_MAX) return { rate: 0, band: "excluded", reason: "other" };
    if (gross <= GROSS_HIGH && other <= OTHER_HIGH) return { rate: 0.17, band: "17", reason: null };
    return { rate: 0.15, band: "15", reason: null };
  }

  /**
   * @param {object} p
   *   gross (원), otherIncome (원), monthly (원), months (1~12),
   *   homeless (bool), houseOk (bool), docs (bool), decisionTax (원|null), marginalRate (0~1)
   */
  function calc(p) {
    if (!M) init();
    var gross = Math.max(0, p.gross || 0);
    var other = Math.max(0, p.otherIncome || 0);
    var monthly = Math.max(0, p.monthly || 0);
    var months = Math.max(0, Math.min(12, Math.round(p.months == null ? 12 : p.months)));
    var annual = Math.round(monthly * months);
    var base = Math.min(annual, RENT_LIMIT);
    var j = judgeRate(gross, other);

    var reqHomeless = !!p.homeless;
    var reqHouse = !!p.houseOk;
    var reqDocs = !!p.docs;
    var reqOk = reqHomeless && reqHouse && reqDocs;
    var eligible = j.rate > 0 && reqOk;

    var credit = eligible ? Math.floor(base * j.rate) : 0;
    var local = Math.round(credit * 0.1);
    var total = credit + local;

    var decisionTax = p.decisionTax;
    if (decisionTax === "" || decisionTax === undefined) decisionTax = null;
    if (decisionTax !== null && (isNaN(decisionTax) || decisionTax < 0)) decisionTax = null;
    var appliedCredit = decisionTax === null ? credit : Math.min(credit, Math.floor(decisionTax));
    var appliedLocal = Math.round(appliedCredit * 0.1);
    var appliedTotal = appliedCredit + appliedLocal;

    var capReached = annual > RENT_LIMIT;
    var remain = Math.max(0, RENT_LIMIT - base);

    // 월세 현금영수증 소득공제(30%)와 비교 — 월세 전액이 25% 문턱을 넘는 사용액에 포함된다고 가정
    var mr = p.marginalRate == null ? 0.15 : Math.max(0, Math.min(1, p.marginalRate));
    var cashDeduction = Math.floor(annual * 0.30);
    var cashSave = Math.round(cashDeduction * mr * 1.1);

    return {
      gross: gross,
      otherIncome: other,
      monthly: monthly,
      months: months,
      annual: annual,
      base: base,
      rate: j.rate,
      band: j.band,
      reason: j.reason,
      reqHomeless: reqHomeless,
      reqHouse: reqHouse,
      reqDocs: reqDocs,
      reqOk: reqOk,
      eligible: eligible,
      credit: credit,
      local: local,
      total: total,
      decisionTax: decisionTax,
      appliedCredit: appliedCredit,
      appliedLocal: appliedLocal,
      appliedTotal: appliedTotal,
      capReached: capReached,
      remain: remain,
      marginalRate: mr,
      cashDeduction: cashDeduction,
      cashSave: cashSave,
      better: total >= cashSave ? "credit" : "cash"
    };
  }

  document.addEventListener("DOMContentLoaded", function () {
    var root = document.getElementById("rentCalc");
    if (!root) return;
    init();

    var $ = function (id) { return document.getElementById(id); };
    var grossEl = $("rGross"), otherEl = $("rOther"), monthlyEl = $("rMonthly"), monthsEl = $("rMonths");
    var decisionEl = $("rDecision"), marginalEl = $("rMarginal");

    var out = {
      refund: $("rRefund"), refundSub: $("rRefundSub"), warn: $("rWarn"),
      rate: $("rRate"), rateNote: $("rRateNote"),
      annual: $("rAnnual"), base: $("rBase"), credit: $("rCredit"), local: $("rLocal"), total: $("rTotal"),
      applied: $("rApplied"), appliedNote: $("rAppliedNote"),
      remain: $("rRemain"),
      cashDeduction: $("rCashDeduction"), cashSave: $("rCashSave"), recommend: $("rRecommend"),
      houseNote: $("rHouseNote")
    };

    function radioVal(name) {
      var el = root.querySelector('input[name="' + name + '"]:checked');
      return el ? el.value : "";
    }

    function render() {
      var gross = M.val(grossEl, "man");
      var other = otherEl && otherEl.value.trim() !== "" ? M.val(otherEl, "man") : 0;
      var monthly = M.val(monthlyEl);
      var months = M.parseNum(monthsEl.value) || 12;
      var houseType = radioVal("houseType") || "small";
      var p = {
        gross: gross,
        otherIncome: other,
        monthly: monthly,
        months: months,
        homeless: radioVal("homeless") === "yes",
        houseOk: houseType !== "none",
        docs: radioVal("docs") === "yes",
        decisionTax: decisionEl && decisionEl.value.trim() !== "" ? M.parseNum(decisionEl.value) : "",
        marginalRate: (M.parseNum(marginalEl.value) || 15) / 100
      };
      var r = calc(p);

      // 공제율 안내
      if (r.reason === "gross") {
        out.rate.textContent = "대상 아님";
        out.rateNote.textContent = "총급여 8,000만 원 초과";
      } else if (r.reason === "other") {
        out.rate.textContent = "대상 아님";
        out.rateNote.textContent = "종합소득금액 7,000만 원 초과";
      } else if (r.rate === 0.17) {
        out.rate.textContent = "17%";
        out.rateNote.textContent = "총급여 5,500만 원 이하 · 종합소득 4,500만 원 이하";
      } else {
        out.rate.textContent = "15%";
        out.rateNote.textContent = "총급여 5,500만 원 초과 ~ 8,000만 원 이하";
      }
      if (out.houseNote) {
        out.houseNote.textContent =
          houseType === "small" ? "국민주택규모 이하 (전용 85㎡ · 수도권·도시지역 외 100㎡ 이하)" :
          houseType === "price" ? "면적 초과 · 기준시가 4억 원 이하 (2026년 기준시가 2025.12.31 공시 기준)" :
          houseType === "large3" ? "기본공제대상 자녀·손자녀 3명 이상 → 전용 100㎡ 이하 (2026년 개정)" :
          "주택 요건 해당 없음";
      }

      // 경고 문구
      var warns = [];
      if (r.reason === "gross") warns.push("총급여가 8,000만 원을 넘어 월세 세액공제 대상이 아닙니다.");
      if (r.reason === "other") warns.push("종합소득금액이 7,000만 원을 넘어 월세 세액공제 대상이 아닙니다.");
      if (!r.reqHomeless) warns.push("과세기간 종료일(12월 31일) 현재 무주택 세대의 세대주(요건을 갖춘 세대원 포함)여야 합니다.");
      if (!r.reqHouse) warns.push("국민주택규모 이하 또는 기준시가 4억 원 이하 주택(주거용 오피스텔·고시원 포함)이어야 합니다.");
      if (!r.reqDocs) warns.push("임대차계약서 주소와 주민등록 주소가 같아야(전입신고) 하고, 계좌이체 등 지급 증빙이 필요합니다.");
      if (r.capReached) warns.push("연간 월세가 1,000만 원을 넘어 초과분 " + M.fmt(r.annual - RENT_LIMIT) + "원은 공제 대상에서 제외됩니다.");
      if (warns.length) {
        out.warn.hidden = false;
        out.warn.innerHTML = "<b>" + (r.eligible ? "확인 필요" : "공제 대상 아님") + "</b> " + warns.join(" ");
      } else {
        out.warn.hidden = true;
      }

      out.refund.textContent = M.fmt(r.appliedTotal);
      out.refundSub.innerHTML = "소득세 <b>" + M.fmt(r.appliedCredit) + "원</b> + 지방소득세 " + M.fmt(r.appliedLocal) + "원 · 공제율 " + (r.rate * 100).toFixed(0) + "%";
      out.annual.textContent = M.fmtWon(r.annual);
      out.base.textContent = M.fmtWon(r.base);
      out.credit.textContent = M.fmtWon(r.credit);
      out.local.textContent = M.fmtWon(r.local);
      out.total.textContent = M.fmtWon(r.total);
      if (r.decisionTax === null) {
        out.applied.textContent = "미적용 (결정세액 미입력)";
        out.appliedNote.textContent = "세액공제는 결정세액 한도 내에서만 적용됩니다.";
      } else {
        out.applied.textContent = M.fmtWon(r.appliedCredit) + " (한도 " + M.fmtWon(r.decisionTax) + ")";
        out.appliedNote.textContent = r.appliedCredit < r.credit
          ? "결정세액 한도에 걸려 " + M.fmt(r.credit - r.appliedCredit) + "원은 공제되지 않습니다."
          : "결정세액 안에서 전액 공제됩니다.";
      }
      out.remain.textContent = r.capReached ? "0원 (한도 소진)" : M.fmtWon(r.remain) + " 남음";

      out.cashDeduction.textContent = M.fmtWon(r.cashDeduction);
      out.cashSave.textContent = M.fmtWon(r.cashSave) + " (한계세율 " + (r.marginalRate * 100).toFixed(0) + "% 기준)";
      if (r.credit === 0 && r.cashSave === 0) {
        out.recommend.textContent = "월세액을 입력하면 두 방식의 절세 효과를 비교해 드립니다.";
      } else if (r.better === "credit") {
        out.recommend.textContent = "월세 세액공제가 " + M.fmt(r.appliedTotal - r.cashSave) + "원 더 유리합니다. 월세 현금영수증을 받았다면 둘 중 하나만 고를 수 있으니 세액공제를 선택하세요.";
      } else {
        out.recommend.textContent = "현금영수증 소득공제 가정값이 " + M.fmt(r.cashSave - r.appliedTotal) + "원 더 큽니다. 다만 실제 소득공제는 총급여 25% 문턱과 한도에 따라 달라지므로 두 계산기를 함께 확인하세요.";
      }
    }

    [grossEl, otherEl, monthlyEl, monthsEl, decisionEl, marginalEl].forEach(function (el) {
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

  window.MoneyCalcRent = { calc: calc, judgeRate: judgeRate, RENT_LIMIT: RENT_LIMIT };
})();
