/*!
 * 연말정산 신용카드 등 사용금액 소득공제 계산 — 2026년 귀속 기준
 * 조세특례제한법 제126조의2 (2025.12.23 개정 반영)
 * 최저사용금액 총급여 25% · 신용 15% / 체크·현금 30% / 문화체육 30% / 전통시장·대중교통 40%
 * 기본한도 300만(7,000만 초과 250만) + 자녀 1명 50만·2명 이상 100만 (초과 시 25만·50만)
 * 추가한도 전통시장·대중교통·문화체육 300만 (7,000만 초과는 전통시장·대중교통 200만)
 */
(function () {
  "use strict";

  var M = null;
  var GROSS_SPLIT = 70000000;   // 7,000만 원 경계

  function init() {
    M = window.MoneySem;
  }

  function baseLimit(gross, children) {
    var ch = Math.min(2, Math.max(0, Math.round(children || 0)));
    if (gross <= GROSS_SPLIT) {
      return ch === 1 ? 3500000 : ch >= 2 ? 4000000 : 3000000;
    }
    return ch === 1 ? 2750000 : ch >= 2 ? 3000000 : 2500000;
  }

  /** 제2항 계산 (한도 적용 전) */
  function core(input) {
    var gross = Math.max(0, input.gross || 0);
    var ch = Math.min(2, Math.max(0, Math.round(input.children || 0)));
    var low = gross <= GROSS_SPLIT;
    var T = Math.floor(gross * 0.25);
    var B = baseLimit(gross, ch);
    var cap = low ? 3000000 : 2000000;

    var creditIn = Math.max(0, input.credit || 0);
    var checkIn = Math.max(0, input.check || 0);
    var market = Math.max(0, input.market || 0);
    var transit = Math.max(0, input.transit || 0);
    var cultureIn = Math.max(0, input.culture || 0);

    // 총급여 7,000만 초과자는 문화체육 우대공제(제2항 제3호)가 없어 신용카드 사용분(15%)으로 합산
    var K = low ? cultureIn : 0;
    var C = creditIn + (low ? 0 : cultureIn);
    var D = checkIn;
    var total = C + D + K + market + transit;

    var rawE = C * 0.15 + D * 0.30 + K * 0.30 + market * 0.40 + transit * 0.40;
    var minusE = 0;
    var caseKey = "under";
    if (total > T) {
      if (T <= C) {
        caseKey = "ga";
        minusE = T * 0.15;
      } else if (T <= C + D + K) {
        caseKey = "na";
        minusE = C * 0.15 + (T - C) * 0.30;
      } else {
        caseKey = low ? "da1" : "da2";
        minusE = C * 0.15 + (D + K) * 0.30 + (T - C - D - K) * 0.40;
      }
    } else {
      minusE = rawE;
    }
    var raw = Math.floor(rawE + 1e-6);
    var minus = Math.floor(minusE + 1e-6);
    var calcAmt = Math.max(0, raw - minus);

    var basic = Math.min(calcAmt, B);
    var excess = Math.max(calcAmt - B, 0);
    var addSumE = market * 0.40 + transit * 0.40 + K * 0.30;
    var addSum = Math.floor(addSumE + 1e-6);
    var addCapEff = Math.min(addSum, cap);
    var add = Math.min(excess, addCapEff);
    var totalDed = basic + add;

    return {
      gross: gross, children: ch, low: low, T: T, B: B, cap: cap,
      C: C, D: D, K: K, market: market, transit: transit, total: total,
      raw: raw, minus: minus, calcAmt: calcAmt, caseKey: caseKey,
      basic: basic, excess: excess, addSum: addSum, addCapEff: addCapEff, add: add, totalDed: totalDed
    };
  }

  /**
   * @param {object} p gross, children, credit, check, market, transit, culture, marginalRate (0~1)
   */
  function calc(p) {
    if (!M) init();
    var c = core(p);
    var mr = p.marginalRate == null ? 0.15 : Math.max(0, Math.min(1, p.marginalRate));
    var save = Math.round(c.totalDed * mr * 1.1);
    var deficit = Math.max(0, c.T - c.total);
    var over = Math.max(0, c.total - c.T);

    // 황금비율 진단용
    var basicHeadroom = Math.max(0, c.B - c.basic);
    var addHeadroom = Math.max(0, c.cap - c.add);
    var creditOver = Math.max(0, c.C - c.T);
    var switchGain = 0;
    if (c.C > c.T) {
      // 신용카드 사용액 중 문턱 초과분을 체크카드·현금영수증으로 옮겼을 때
      var alt = core({
        gross: c.gross, children: c.children,
        credit: Math.max(0, c.C - creditOver), check: c.D + creditOver,
        market: c.market, transit: c.transit, culture: c.low ? c.K : 0
      });
      switchGain = Math.max(0, alt.totalDed - c.totalDed);
    }
    // 기본한도까지 남은 공제를 채우는 데 필요한 추가 지출 (원)
    var needCheck = basicHeadroom > 0 ? Math.ceil(basicHeadroom / 0.30) : 0;
    var needMarket = basicHeadroom > 0 ? Math.ceil(basicHeadroom / 0.40) : 0;
    var needCredit = basicHeadroom > 0 ? Math.ceil(basicHeadroom / 0.15) : 0;
    // 체크카드만으로 기본한도를 채우는 최소 총사용액
    var totalForBasic = c.T + Math.ceil(c.B / 0.30);
    // 현재 신용:체크 비중
    var creditShare = c.total > 0 ? c.C / c.total : 0;
    var checkShare = c.total > 0 ? c.D / c.total : 0;

    return {
      core: c,
      gross: c.gross, children: c.children, T: c.T, B: c.B, cap: c.cap,
      C: c.C, D: c.D, K: c.K, market: c.market, transit: c.transit, total: c.total,
      raw: c.raw, minus: c.minus, calcAmt: c.calcAmt, caseKey: c.caseKey,
      basic: c.basic, excess: c.excess, addSum: c.addSum, addCapEff: c.addCapEff,
      add: c.add, totalDed: c.totalDed, marginalRate: mr, save: save,
      deficit: deficit, over: over,
      basicHeadroom: basicHeadroom, addHeadroom: addHeadroom,
      creditOver: creditOver, switchGain: switchGain,
      needCheck: needCheck, needMarket: needMarket, needCredit: needCredit,
      totalForBasic: totalForBasic,
      creditShare: creditShare, checkShare: checkShare
    };
  }

  document.addEventListener("DOMContentLoaded", function () {
    var root = document.getElementById("cardCalc");
    if (!root) return;
    init();

    var $ = function (id) { return document.getElementById(id); };
    var els = {
      gross: $("cGross"), children: $("cChildren"),
      credit: $("cCredit"), check: $("cCheck"), market: $("cMarket"), transit: $("cTransit"), culture: $("cCulture"),
      marginal: $("cRate")
    };
    var out = {
      total: $("cTotal"), totalSub: $("cTotalSub"), warn: $("cWarn"),
      bar1: $("cBar1"), bar2: $("cBar2"),
      threshold: $("cThreshold"), used: $("cUsed"), over: $("cOver"),
      raw: $("cRaw"), minus: $("cMinus"), calc: $("cCalc"),
      baseLimit: $("cBaseLimit"), basic: $("cBasic"), addCap: $("cAddCap"), add: $("cAdd"),
      totalRow: $("cTotalRow"), save: $("cSave"),
      diag: $("cDiag"), ratio: $("cRatio")
    };

    function render() {
      var gross = M.val(els.gross, "man");
      var children = M.parseNum(els.children.value);
      var p = {
        gross: gross,
        children: children,
        credit: M.val(els.credit),
        check: M.val(els.check),
        market: M.val(els.market),
        transit: M.val(els.transit),
        culture: M.val(els.culture),
        marginalRate: (M.parseNum(els.marginal.value) || 15) / 100
      };
      var r = calc(p);

      out.total.textContent = M.fmt(r.totalDed);
      out.totalSub.innerHTML = "기본한도 <b>" + M.fmt(r.basic) + "원</b> + 추가한도 " + M.fmt(r.add) + "원 · 절세 약 " + M.fmt(r.save) + "원";

      var warns = [];
      if (gross <= 0) warns.push("총급여를 입력하세요.");
      if (r.deficit > 0 && gross > 0) {
        warns.push("연간 총 사용액이 최저사용금액(총급여의 25% " + M.fmt(r.T) + "원)보다 " + M.fmt(r.deficit) + "원 적어 소득공제가 0원입니다.");
      }
      if (!r.core.low && p.culture > 0) {
        warns.push("총급여 7,000만 원 초과자는 문화체육 우대공제(30%)가 없어 문화비를 신용카드 사용분(15%)으로 계산했습니다.");
      }
      if (warns.length) {
        out.warn.hidden = false;
        out.warn.innerHTML = "<b>확인</b> " + warns.join(" ");
      } else {
        out.warn.hidden = true;
      }

      var denom = Math.max(1, r.totalDed);
      out.bar1.style.width = (r.basic / denom * 100).toFixed(1) + "%";
      out.bar2.style.width = (r.add / denom * 100).toFixed(1) + "%";

      out.threshold.textContent = M.fmtWon(r.T);
      out.used.textContent = M.fmtWon(r.total);
      out.over.textContent = r.deficit > 0 ? "미달 (" + M.fmtWon(r.deficit) + " 부족)" : M.fmtWon(r.over) + " 초과";
      out.raw.textContent = M.fmtWon(r.raw);
      out.minus.textContent = M.fmtWon(r.minus) + (r.caseKey === "under" ? " (문턱 미달)" : "");
      out.calc.textContent = M.fmtWon(r.calcAmt);
      out.baseLimit.textContent = M.fmtWon(r.B) + (r.children >= 2 ? " (자녀 2명 이상)" : r.children === 1 ? " (자녀 1명)" : "");
      out.basic.textContent = M.fmtWon(r.basic);
      out.addCap.textContent = M.fmtWon(r.cap) + " 중 " + M.fmtWon(r.addCapEff) + " 가능";
      out.add.textContent = M.fmtWon(r.add);
      out.totalRow.textContent = M.fmtWon(r.totalDed);
      out.save.textContent = M.fmtWon(r.save) + " (한계세율 " + (r.marginalRate * 100).toFixed(0) + "% + 지방소득세)";

      // 비중
      out.ratio.textContent =
        "현재 신용 " + (r.creditShare * 100).toFixed(1) + "% · 체크·현금 " + (r.checkShare * 100).toFixed(1) + "%" +
        (r.total > 0 ? " · 전통시장·대중교통·문화비 " + (((r.market + r.transit + r.K) / r.total) * 100).toFixed(1) + "%" : "");

      // 황금비율 진단
      var li = [];
      if (gross <= 0) {
        li.push("총급여와 카드 사용액을 입력하면 황금비율을 진단해 드립니다.");
      } else {
        // 1) 문턱
        if (r.deficit > 0) {
          li.push("<b>문턱 미달</b> — 최저사용금액까지 " + M.fmt(r.deficit) + "원 부족합니다. 체크카드·현금영수증으로 이 금액을 채우면 그다음 원부터 30% 공제가 시작됩니다. (신용카드로 채우면 15%만 적용된 뒤 초과분부터 30%)");
        } else if (r.caseKey === "ga") {
          li.push("<b>문턱을 신용카드가 채웠습니다</b> — 신용카드 사용액이 최저사용금액을 " + M.fmt(r.creditOver) + "원 초과했습니다. 이 부분은 15%만 공제되므로 체크카드·현금영수증으로 바꾸면 공제가 " + M.fmt(r.switchGain) + "원(절세 약 " + M.fmt(Math.round(r.switchGain * r.marginalRate * 1.1)) + "원) 늘어납니다.");
        } else if (r.caseKey === "na") {
          li.push("<b>문턱을 체크·현금·문화비가 채웠습니다</b> — 문턱을 넘는 금액은 모두 30% 공제입니다. 여기에 전통시장·대중교통(40%)을 더하면 공제율이 올라갑니다.");
        } else {
          li.push("<b>문턱을 전통시장·대중교통이 채웠습니다</b> — 문턱을 넘는 사용액이 40% 공제를 받는 가장 유리한 구조입니다.");
        }
        // 2) 한도
        if (r.basicHeadroom > 0) {
          li.push("<b>기본한도 여유 " + M.fmt(r.basicHeadroom) + "원</b> — 체크카드·현금영수증으로 " + M.fmt(r.needCheck) + "원을 더 쓰면 기본한도(" + M.fmt(r.B) + "원)를 채웁니다. 전통시장·대중교통이면 " + M.fmt(r.needMarket) + "원, 신용카드면 " + M.fmt(r.needCredit) + "원이 필요합니다.");
        } else if (r.addHeadroom > 0) {
          li.push("<b>기본한도 소진, 추가한도 여력 " + M.fmt(r.addHeadroom) + "원</b> — 전통시장·대중교통(40%)은 약 " + M.fmt(Math.ceil(r.addHeadroom / 0.40)) + "원, 문화체육(30%, 총급여 7,000만 이하)은 약 " + M.fmt(Math.ceil(r.addHeadroom / 0.30)) + "원을 더 쓰면 한도까지 채웁니다.");
        } else if (r.totalDed > 0) {
          li.push("<b>한도까지 모두 채웠습니다</b> — 더 써도 소득공제는 늘지 않으므로 남은 지출은 다른 공제(연금저축·IRP 등)를 우선하세요.");
        }
        // 3) 비율
        if (r.total > 0) {
          if (r.creditOver > 0) {
            li.push("<b>권장 비율</b> — 신용카드 사용액은 최저사용금액 " + M.fmt(r.T) + "원 이하로 줄이고(" + M.fmt(r.creditOver) + "원 초과분은 체크카드·현금영수증으로), 나머지는 체크카드·현금영수증을 쓰는 것이 기본입니다.");
          } else {
            li.push("<b>권장 비율</b> — 신용카드는 " + M.fmt(r.T) + "원 이하로 묶고 체크카드·현금영수증 비중을 늘리세요. 체크카드만으로 기본한도(" + M.fmt(r.B) + "원)를 채우려면 연간 " + M.fmt(r.totalForBasic) + "원(최저사용금액 포함)을 써야 합니다.");
          }
          if (r.addHeadroom > 0 && r.basicHeadroom <= 0) {
            li.push("<b>추가한도 활용</b> — 전통시장·대중교통(40%)과 문화체육(30%, 도서·공연·영화·박물관·미술관·체육시설) 사용분은 기본한도와 별도로 최대 " + M.fmt(r.cap) + "원까지 추가 공제됩니다.");
          }
        }
      }
      out.diag.innerHTML = "<ul style=\"margin:8px 0 0;padding-left:18px;font-size:.82rem;line-height:1.65\">" + li.map(function (s) { return "<li style=\"margin-bottom:5px\">" + s + "</li>"; }).join("") + "</ul>";
    }

    Object.keys(els).forEach(function (k) {
      var el = els[k];
      if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("change", render);
      el.addEventListener("valuechange", render);
    });
    M.bindChips(root, render);
    render();
  });

  window.MoneyCalcCard = { calc: calc, core: core, baseLimit: baseLimit };
})();
