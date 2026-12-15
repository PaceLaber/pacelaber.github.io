/*
 * PaceLab — Analyse automatique (analysis.js)
 * ------------------------------------------------------------
 * Règles statistiques déterministes (aucune IA, aucune API).
 * Chaque fonction renvoie des données structurées + des phrases
 * d'explication en français. Un futur assistant IA pourra
 * réutiliser ces résultats comme contexte.
 */
(function (global) {
  "use strict";

  var Calc = global.PaceLabCalc;

  function pct1(n) {
    return (Math.round(n * 10) / 10).toFixed(1);
  }

  function signed(n, digits) {
    var v = Number(n).toFixed(digits === undefined ? 1 : digits);
    return (n > 0 ? "+" : "") + v;
  }

  function fmtPacePerKm(secPerKm, unit) {
    var val = Calc.formatPace(Calc.paceForUnit(secPerKm, unit === "400" ? "400" : "km"));
    return val + (unit === "400" ? "/400 m" : "/km");
  }

  function segmentLabel(seg) {
    return seg.fromM + "–" + seg.toM + " m";
  }

  /* ---------- Analyse d'une course ---------- */

  /*
   * Analyse une performance qui possède des temps intermédiaires.
   * Retourne null s'il n'y a pas de passages exploitables.
   */
  function analyzeRace(perf, opts) {
    opts = opts || {};
    var paceUnit = opts.paceUnit === "400" ? "400" : "km";
    if (!perf || !Array.isArray(perf.splits) || perf.splits.length === 0) return null;
    var segments = Calc.segmentTimes(perf.splits, perf.timeSec, perf.distance);
    if (!segments.length) return null;

    var total = Calc.toCs(perf.timeSec);

    /* Allure moyenne pondérée par la distance. */
    var avgPace = Calc.paceSecPerKm(perf.distance, perf.timeSec);

    var fastest = segments[0];
    var slowest = segments[0];
    for (var i = 1; i < segments.length; i++) {
      if (segments[i].paceSecPerKm < fastest.paceSecPerKm) fastest = segments[i];
      if (segments[i].paceSecPerKm > slowest.paceSecPerKm) slowest = segments[i];
    }

    /* Régularité : écart type et coefficient de variation (CV) des allures. */
    var paces = segments.map(function (s) {
      return s.paceSecPerKm;
    });
    var meanPace = paces.reduce(function (a, b) {
      return a + b;
    }, 0) / paces.length;
    var variance = paces.reduce(function (a, p) {
      return a + (p - meanPace) * (p - meanPace);
    }, 0) / paces.length;
    var sd = Math.sqrt(variance);
    var cv = meanPace > 0 ? (sd / meanPace) * 100 : 0;

    var level = "Irrégulier";
    var levelKey = "low";
    if (cv <= 2.5) {
      level = "Très régulier";
      levelKey = "great";
    } else if (cv <= 5) {
      level = "Régulier";
      levelKey = "good";
    } else if (cv <= 8) {
      level = "Moyennement régulier";
      levelKey = "medium";
    }

    var gapPct = avgPace > 0 ? ((slowest.paceSecPerKm - fastest.paceSecPerKm) / avgPace) * 100 : 0;
    var half = Calc.halfComparison(segments, perf.timeSec, perf.distance);

    /* Phrase de synthèse, construite par règles. */
    var summary = [];
    summary.push(
      "Passage le plus rapide : portion " + segmentLabel(fastest) + " en " + fastest.timeSec.toFixed(2) + " s (" + fmtPacePerKm(fastest.paceSecPerKm, paceUnit) + ")."
    );
    summary.push(
      "Passage le plus lent : portion " + segmentLabel(slowest) + " en " + slowest.timeSec.toFixed(2) + " s (" + fmtPacePerKm(slowest.paceSecPerKm, paceUnit) + ")."
    );
    summary.push(
      "Écart entre le plus rapide et le plus lent : " + pct1(gapPct) + " % de l'allure moyenne (" + pct1((slowest.paceSecPerKm - fastest.paceSecPerKm)) + " s/km)."
    );
    summary.push(
      "Régularité : " + level.toLowerCase() + " (CV " + pct1(cv) + " %). Le CV mesure la variation des allures : plus il est bas, plus la course est régulière."
    );

    if (half) {
      var halfText =
        "Première moitié : " + Calc.formatTime(half.firstHalfSec) + " · Seconde moitié : " + Calc.formatTime(half.secondHalfSec) + ". ";
      if (Math.abs(half.diffSec) < 0.05) {
        halfText += "Allure parfaitement équilibrée entre les deux moitiés.";
      } else if (half.diffSec > 0) {
        halfText += "Tu as perdu " + half.diffSec.toFixed(2) + " s sur la seconde moitié (départ plus rapide).";
      } else {
        halfText += "Tu as gagné " + Math.abs(half.diffSec).toFixed(2) + " s sur la seconde moitié (accélération).";
      }
      if (!half.exact) halfText += " (Estimation à partir des portions disponibles.)";
      summary.push(halfText);
    }

    return {
      segments: segments,
      fastest: fastest,
      slowest: slowest,
      avgPaceSecPerKm: avgPace,
      meanSegmentPace: meanPace,
      sdPace: sd,
      cvPct: cv,
      level: level,
      levelKey: levelKey,
      gapPct: gapPct,
      gapSecPerKm: slowest.paceSecPerKm - fastest.paceSecPerKm,
      half: half,
      summary: summary,
      totalCs: total,
    };
  }

  /* ---------- Comparaison de deux performances ---------- */

  /*
   * Compare deux performances de même distance.
   * a = référence, b = nouvelle performance.
   */
  function compareRaces(a, b) {
    if (!a || !b || Number(a.distance) !== Number(b.distance)) return null;
    var delta = Calc.fromCs(Calc.toCs(b.timeSec) - Calc.toCs(a.timeSec));
    var prog = Calc.progressionPercent(a.timeSec, b.timeSec);

    var aPace = Calc.paceSecPerKm(a.distance, a.timeSec);
    var bPace = Calc.paceSecPerKm(b.distance, b.timeSec);

    /* Comparaison portion par portion si les points de passage sont identiques. */
    var segmentComparison = null;
    var segmentNote = "";
    var aHas = Array.isArray(a.splits) && a.splits.length > 0;
    var bHas = Array.isArray(b.splits) && b.splits.length > 0;
    if (aHas && bHas) {
      var aDist = Calc.sortSplits(a.splits).map(function (s) { return s.distance; });
      var bDist = Calc.sortSplits(b.splits).map(function (s) { return s.distance; });
      if (aDist.join(",") === bDist.join(",")) {
        var segA = Calc.segmentTimes(a.splits, a.timeSec, a.distance);
        var segB = Calc.segmentTimes(b.splits, b.timeSec, b.distance);
        if (segA.length && segA.length === segB.length) {
          segmentComparison = segA.map(function (sa, i) {
            var sb = segB[i];
            return {
              fromM: sa.fromM,
              toM: sa.toM,
              label: segmentLabel(sa),
              aTimeSec: sa.timeSec,
              bTimeSec: sb.timeSec,
              diffSec: Calc.fromCs(Calc.toCs(sb.timeSec) - Calc.toCs(sa.timeSec)),
              aPace: sa.paceSecPerKm,
              bPace: sb.paceSecPerKm,
            };
          });
        }
      } else {
        segmentNote = "La comparaison des portions demande les mêmes points de passage sur les deux performances.";
      }
    } else {
      segmentNote = "Ajoute des temps intermédiaires aux deux performances pour comparer les portions.";
    }

    return {
      sameDistance: true,
      a: a,
      b: b,
      timeDeltaSec: delta,
      progressionPct: prog,
      faster: b.timeSec < a.timeSec,
      equal: delta === 0,
      paceDeltaSecPerKm: bPace - aPace,
      speedDeltaKmh: Calc.averageSpeedKmh(b.distance, b.timeSec) - Calc.averageSpeedKmh(a.distance, a.timeSec),
      segmentComparison: segmentComparison,
      segmentNote: segmentNote,
    };
  }

  /* ---------- Statistiques sur une période ---------- */

  function statsForPeriod(perfs, distance, from, to) {
    var list = (perfs || []).filter(function (p) {
      if (Number(p.distance) !== Number(distance)) return false;
      if (from && p.date < from) return false;
      if (to && p.date > to) return false;
      return true;
    }).slice().sort(function (x, y) {
      return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.timeSec || 0) - (y.timeSec || 0);
    });

    if (!list.length) {
      return { count: 0, best: null, averageSec: null, latest: null, perfs: [] };
    }
    var best = list[0];
    var sumCs = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].timeSec < best.timeSec) best = list[i];
      sumCs += Calc.toCs(list[i].timeSec);
    }
    return {
      count: list.length,
      best: best,
      averageSec: Calc.fromCs(sumCs / list.length),
      latest: list[list.length - 1],
      perfs: list,
    };
  }

  /*
   * Compare deux périodes [fromA..toA] et [fromB..toB] pour une distance.
   */
  function comparePeriods(perfs, distance, fromA, toA, fromB, toB) {
    var A = statsForPeriod(perfs, distance, fromA, toA);
    var B = statsForPeriod(perfs, distance, fromB, toB);
    var progressionPct = null;
    var summary = [];
    if (!A.count && !B.count) {
      summary.push("Aucune performance sur cette distance dans les deux périodes.");
    } else if (!A.count) {
      summary.push("Aucune performance en période A : impossible de comparer.");
    } else if (!B.count) {
      summary.push("Aucune performance en période B : impossible de comparer.");
    } else {
      /* On repère la période la plus ancienne pour calculer la progression dans le bon sens. */
      var aIsOlder = (fromA || "") <= (fromB || "");
      var older = aIsOlder ? A : B;
      var newer = aIsOlder ? B : A;
      var olderKey = aIsOlder ? "A" : "B";
      var newerKey = aIsOlder ? "B" : "A";
      progressionPct = Calc.progressionPercent(older.best.timeSec, newer.best.timeSec);
      summary.push(
        "Meilleure performance : " + Calc.formatTime(A.best.timeSec) + " en période A contre " + Calc.formatTime(B.best.timeSec) + " en période B."
      );
      summary.push(
        "De la période la plus ancienne (" + olderKey + ", " + Calc.formatTime(older.best.timeSec) + ") à la plus récente (" + newerKey + ", " + Calc.formatTime(newer.best.timeSec) + ") : " +
        signed(progressionPct) + " % (" + signed(newer.best.timeSec - older.best.timeSec) + " s)."
      );
      var avgDiff = Calc.fromCs(Calc.toCs(B.averageSec) - Calc.toCs(A.averageSec));
      summary.push("Temps moyen : " + Calc.formatTime(A.averageSec) + " (A) · " + Calc.formatTime(B.averageSec) + " (B). Écart des moyennes (B − A) : " + signed(avgDiff) + " s.");
    }
    return { A: A, B: B, progressionPct: progressionPct, summary: summary };
  }

  /* ---------- Synthèse de progression ---------- */

  /*
   * Résume la progression sur une distance donnée.
   * La liste est triée par date croissante.
   */
  function summarizeProgression(perfs, distance) {
    var list = (perfs || []).filter(function (p) {
      return Number(p.distance) === Number(distance);
    }).slice().sort(function (x, y) {
      return x.date < y.date ? -1 : x.date > y.date ? 1 : 0;
    });
    if (!list.length) return null;

    var first = list[0];
    var latest = list[list.length - 1];
    var best = list[0];
    for (var i = 1; i < list.length; i++) if (list[i].timeSec < best.timeSec) best = list[i];

    var pct = list.length > 1 ? Calc.progressionPercent(first.timeSec, latest.timeSec) : null;
    var summary = [];
    if (list.length === 1) {
      summary.push("Une seule performance sur " + distance + " m : " + Calc.formatTime(first.timeSec) + ".");
    } else {
      summary.push(
        "De " + Calc.formatTime(first.timeSec) + " à " + Calc.formatTime(latest.timeSec) + " sur " + distance + " m : " + signed(pct) + " % de progression."
      );
      summary.push("Meilleure performance : " + Calc.formatTime(best.timeSec) + ".");
    }
    return {
      count: list.length,
      first: first,
      latest: latest,
      best: best,
      progressionPct: pct,
      summary: summary,
      perfs: list,
    };
  }

  global.PaceLabAnalysis = {
    analyzeRace: analyzeRace,
    compareRaces: compareRaces,
    statsForPeriod: statsForPeriod,
    comparePeriods: comparePeriods,
    summarizeProgression: summarizeProgression,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
