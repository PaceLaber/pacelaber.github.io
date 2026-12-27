/*
 * PaceLab — Moteur de calcul sportif (calc.js)
 * ------------------------------------------------------------
 * Ce fichier ne touche pas à la page : il ne contient que des
 * fonctions mathématiques pures, faciles à tester.
 * Il est utilisable dans le navigateur (window.PaceLabCalc).
 */
(function (global) {
  "use strict";

  /* Distances prises en charge (en mètres) et types de performance. */
  var DISTANCES = [400, 800, 1000, 1500, 2000, 3000];
  var TYPES = ["course", "chrono", "entrainement"];
  var TYPE_LABELS = { course: "Course", chrono: "Chrono-test", entrainement: "Entraînement" };

  /* Limites de crédibilité : vitesse max 12,5 m/s, vitesse min 1 m/s. */
  var MAX_SPEED_MS = 12.5;
  var MIN_SPEED_MS = 1;

  /* ---------- Outils internes ---------- */

  function round2(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  /* Conversion en centièmes (entiers) pour des soustractions exactes. */
  function toCs(sec) {
    return Math.round(sec * 100);
  }

  function fromCs(cs) {
    return cs / 100;
  }

  function isValidNumber(n) {
    return typeof n === "number" && Number.isFinite(n);
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function localTodayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function isRealDate(iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    var parts = iso.split("-").map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.getFullYear() === parts[0] && d.getMonth() === parts[1] - 1 && d.getDate() === parts[2];
  }

 
/* ---------- Lecture et affichage des temps ---------- */

/*
 * Transforme un texte en secondes.
 * Formats acceptés :
 * "2:04", "2:04.56", "2:04,56",
 * "2.04" (minutes.secondes),
 * "124.56" (secondes.centiemes),
 * "124" (secondes).
 */
function parseTime(raw) {
  if (raw === null || raw === undefined) {
    return { ok: false, error: "Saisis un temps." };
  }

  var s = String(raw).trim().replace(/\s+/g, "").replace(/,/g, ".");

  if (!s) {
    return { ok: false, error: "Saisis un temps." };
  }

  var seconds;
  var m;

  // Format minutes:secondes ou minutes:secondes.centiemes
  m = s.match(/^(\d{1,2}):(\d{1,2})(?:\.(\d{1,2}))?$/);

  if (m) {
    var min = Number(m[1]);
    var sec = Number(m[2]);

    if (sec > 59) {
      return {
        ok: false,
        error: "Les secondes vont de 0 à 59."
      };
    }

    var frac = m[3] ? Number(m[3].padEnd(2, "0")) : 0;
    seconds = min * 60 + sec + frac / 100;

  } else {

    // Format minutes.secondes (exemple : 2.04)
    m = s.match(/^(\d{1,2})\.(\d{1,2})$/);

    if (m) {
      var min2 = Number(m[1]);
      var sec2 = Number(m[2]);

      if (sec2 > 59) {
        return {
          ok: false,
          error: "Les secondes vont de 0 à 59."
        };
      }

      seconds = min2 * 60 + sec2;

    } else {

      // Format secondes.centiemes (exemple : 124.56)
      m = s.match(/^(\d{3,4})\.(\d{1,2})$/);

      if (m) {
        var frac2 = Number(m[2].padEnd(2, "0"));
        seconds = Number(m[1]) + frac2 / 100;

      } else {

        // Format secondes entières (exemple : 124)
        m = s.match(/^(\d{1,4})$/);

        if (!m) {
          return {
            ok: false,
            error: "Format invalide. Utilise 2.04 ou 2:04."
          };
        }

        seconds = Number(m[1]);
      }
    }
  }

  if (seconds <= 0) {
    return {
      ok: false,
      error: "Le temps doit être supérieur à 0."
    };
  }

  if (seconds > 3600) {
    return {
      ok: false,
      error: "Le temps ne peut pas dépasser 60 minutes."
    };
  }

  return {
    ok: true,
    seconds: round2(seconds)
  };
}

  }

  /*
   * Affiche des secondes au format "m:ss.cc".
   * showHundredths = false : arrondi à la seconde et sans centièmes.
   */
  function formatTime(sec, showHundredths) {
    if (showHundredths === undefined) showHundredths = true;
    if (!isValidNumber(sec) || sec < 0) return "—";
    var totalCs = showHundredths ? Math.round(sec * 100) : Math.round(sec) * 100;
    var cs = totalCs % 100;
    var totalSec = Math.floor(totalCs / 100);
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    var base = m + ":" + pad2(s);
    return showHundredths ? base + "." + pad2(cs) : base;
  }

  /* Affiche une allure (en secondes par unité) au format "m:ss". */
  function formatPace(secPerUnit) {
    if (!isValidNumber(secPerUnit) || secPerUnit < 0) return "—";
    var total = Math.round(secPerUnit);
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ":" + pad2(s);
  }

  /* Convertit une allure en s/km vers l'unité choisie ("km" ou "400" m). */
  function paceForUnit(secPerKm, unit) {
    return unit === "400" ? secPerKm * 0.4 : secPerKm;
  }

  /* ---------- Formules principales ---------- */

  /* Vitesse moyenne en km/h = (distance en km) / (temps en heures). */
  function averageSpeedKmh(distanceM, timeSec) {
    if (!(distanceM > 0) || !(timeSec > 0)) return 0;
    return distanceM / 1000 / (timeSec / 3600);
  }

  /* Vitesse moyenne en m/s. */
  function speedMs(distanceM, timeSec) {
    if (!(distanceM > 0) || !(timeSec > 0)) return 0;
    return distanceM / timeSec;
  }

  /* Allure en secondes par km = temps en secondes / distance en km. */
  function paceSecPerKm(distanceM, timeSec) {
    if (!(distanceM > 0) || !(timeSec > 0)) return 0;
    return timeSec / (distanceM / 1000);
  }

  /*
   * Progression en % = ((ancien temps - nouveau temps) / ancien temps) x 100.
   * Résultat positif = amélioration (le temps a baissé).
   */
  function progressionPercent(oldSec, newSec) {
    if (!(oldSec > 0) || !isValidNumber(newSec)) return null;
    return ((oldSec - newSec) / oldSec) * 100;
  }

  /*
   * Temps de passage à intervalles réguliers (allure constante).
   * Exemple : 800 m en 124 s, pas de 200 m -> 31, 62, 93, 124 s.
   */
  function passageTimes(distanceM, totalSec, stepM) {
    if (!(distanceM > 0) || !(totalSec > 0) || !(stepM > 0)) return [];
    var out = [];
    for (var mark = stepM; mark <= distanceM; mark += stepM) {
      out.push({ distance: mark, timeSec: round2((totalSec * mark) / distanceM) });
    }
    if (out.length === 0 || out[out.length - 1].distance !== distanceM) {
      out.push({ distance: distanceM, timeSec: round2(totalSec) });
    }
    return out;
  }

  /* Trie et nettoie une liste de passages (distance croissante). */
  function sortSplits(splits) {
    if (!Array.isArray(splits)) return [];
    return splits
      .filter(function (s) {
        return s && isValidNumber(Number(s.distance)) && isValidNumber(Number(s.timeSec));
      })
      .map(function (s) {
        return { distance: Number(s.distance), timeSec: round2(Number(s.timeSec)) };
      })
      .sort(function (a, b) {
        return a.distance - b.distance;
      });
  }

  /*
   * Temps de chaque portion.
   * Temps d'une portion = temps cumulé actuel - temps cumulé précédent.
   * Le dernier point est l'arrivée (distance totale, temps total).
   */
  function segmentTimes(splits, totalSec, distanceM) {
    if (!(distanceM > 0) || !(totalSec > 0)) return [];
    var points = [{ distance: 0, timeCs: 0 }];
    var clean = sortSplits(splits);
    for (var i = 0; i < clean.length; i++) {
      var sp = clean[i];
      var cs = toCs(sp.timeSec);
      if (sp.distance <= 0 || sp.distance >= distanceM) continue;
      if (cs <= points[points.length - 1].timeCs || cs >= toCs(totalSec)) continue;
      points.push({ distance: sp.distance, timeCs: cs });
    }
    points.push({ distance: distanceM, timeCs: toCs(totalSec) });

    var segments = [];
    for (var j = 1; j < points.length; j++) {
      var a = points[j - 1];
      var b = points[j];
      var dist = b.distance - a.distance;
      var tSec = fromCs(b.timeCs - a.timeCs);
      if (dist <= 0 || tSec <= 0) return [];
      segments.push({
        fromM: a.distance,
        toM: b.distance,
        distanceM: dist,
        timeSec: tSec,
        paceSecPerKm: round2(tSec / (dist / 1000)),
        speedKmh: round2(averageSpeedKmh(dist, tSec)),
      });
    }
    return segments;
  }

  /*
   * Compare la première et la seconde moitié de la course.
   * Si aucun passage ne tombe pile au milieu, on estime l'allure
   * constante à l'intérieur de la portion qui contient le milieu.
   */
  function halfComparison(segments, totalSec, distanceM) {
    if (!segments || !segments.length || !(distanceM > 0) || !(totalSec > 0)) return null;
    var halfM = distanceM / 2;
    var cumDist = 0;
    var cumCs = 0;
    var exact = false;
    var halfCs = null;
    for (var i = 0; i < segments.length; i++) {
      var seg = segments[i];
      if (seg.toM === halfM) {
        exact = true;
        halfCs = cumCs + toCs(seg.timeSec);
        break;
      }
      if (seg.fromM < halfM && halfM < seg.toM) {
        var ratio = (halfM - seg.fromM) / seg.distanceM;
        halfCs = Math.round(cumCs + ratio * toCs(seg.timeSec));
        break;
      }
      cumDist += seg.distanceM;
      cumCs += toCs(seg.timeSec);
    }
    if (halfCs === null) return null;
    var totalCs = toCs(totalSec);
    return {
      exact: exact,
      firstHalfSec: fromCs(halfCs),
      secondHalfSec: fromCs(totalCs - halfCs),
      diffSec: fromCs(totalCs - 2 * halfCs), // > 0 : seconde moitié plus lente
    };
  }

  /* ---------- Validation ---------- */

  function validateSplits(distanceM, totalSec, splits) {
    var errors = [];
    if (splits === undefined || splits === null) return errors;
    if (!Array.isArray(splits)) return ["Les temps intermédiaires sont illisibles."];

    var list = sortSplits(splits);
    if (list.length !== splits.length) {
      errors.push("Un temps intermédiaire est incomplet.");
      return errors;
    }

    var prevDistance = 0;
    var prevCs = 0;
    for (var i = 0; i < list.length; i++) {
      var sp = list[i];
      var label = sp.distance + " m";

      if (!(sp.distance > 0) || !(sp.distance < distanceM)) {
        errors.push("Le passage à " + label + " doit être situé avant l'arrivée (" + distanceM + " m).");
        continue;
      }
      if (sp.distance % 100 !== 0) {
        errors.push("Le passage à " + label + " doit être un multiple de 100 m.");
      }
      if (sp.distance === prevDistance) {
        errors.push("Le passage à " + label + " est en double.");
        continue;
      }
      if (!(sp.timeSec > 0)) {
        errors.push("Le temps du passage à " + label + " doit être supérieur à 0.");
        continue;
      }
      var cs = toCs(sp.timeSec);
      if (cs >= toCs(totalSec)) {
        errors.push(
          "Le passage à " + label + " (" + formatTime(sp.timeSec) + ") doit être plus rapide que le temps final (" + formatTime(totalSec) + ")."
        );
      } else if (cs <= prevCs) {
        errors.push(
          "Les temps de passage doivent être croissants : vérifie le passage à " + label + " (" + formatTime(sp.timeSec) + ")."
        );
      }
      if (sp.timeSec < sp.distance / MAX_SPEED_MS) {
        errors.push("Le passage à " + label + " (" + formatTime(sp.timeSec) + ") semble trop rapide.");
      }
      prevDistance = sp.distance;
      prevCs = cs;
    }
    return errors;
  }

  /*
   * Valide une performance complète avant sauvegarde.
   * input = { distance, timeSec, date, type, splits, comment }
   */
  function validatePerformanceInput(input) {
    var errors = [];
    if (!input || typeof input !== "object") return { ok: false, errors: ["Données invalides."] };

    var distance = Number(input.distance);
    if (DISTANCES.indexOf(distance) === -1) {
      errors.push("Distance non prise en charge. Choisis 400, 800, 1 000, 1 500, 2 000 ou 3 000 m.");
    }

    var timeSec = Number(input.timeSec);
    if (!isValidNumber(timeSec) || timeSec <= 0) {
      errors.push("Le temps est invalide.");
    } else if (DISTANCES.indexOf(distance) !== -1) {
      var minSec = distance / MAX_SPEED_MS;
      var maxSec = distance / MIN_SPEED_MS;
      if (timeSec < minSec) {
        errors.push(
          "Un temps de " + formatTime(timeSec) + " semble trop rapide pour un " + distance + " m (minimum plausible : " + formatTime(minSec) + ")."
        );
      } else if (timeSec > maxSec) {
        errors.push(
          "Un temps de " + formatTime(timeSec) + " semble trop lent pour un " + distance + " m (maximum plausible : " + formatTime(maxSec) + ")."
        );
      }
    }

    if (!isRealDate(input.date)) {
      errors.push("La date est invalide.");
    } else if (input.date > localTodayISO()) {
      errors.push("La date ne peut pas être dans le futur.");
    }

    if (TYPES.indexOf(input.type) === -1) {
      errors.push("Le type de performance est invalide.");
    }

    if (input.comment !== undefined && input.comment !== null) {
      if (typeof input.comment !== "string") errors.push("Le commentaire est invalide.");
      else if (input.comment.length > 300) errors.push("Le commentaire ne peut pas dépasser 300 caractères.");
    }

    if (isValidNumber(timeSec) && timeSec > 0 && DISTANCES.indexOf(distance) !== -1) {
      errors = errors.concat(validateSplits(distance, timeSec, input.splits || []));
    }

    return { ok: errors.length === 0, errors: errors };
  }

  /* ---------- Export du moteur ---------- */

  global.PaceLabCalc = {
    DISTANCES: DISTANCES,
    TYPES: TYPES,
    TYPE_LABELS: TYPE_LABELS,
    MAX_SPEED_MS: MAX_SPEED_MS,
    MIN_SPEED_MS: MIN_SPEED_MS,
    round2: round2,
    toCs: toCs,
    fromCs: fromCs,
    localTodayISO: localTodayISO,
    isRealDate: isRealDate,
    parseTime: parseTime,
    formatTime: formatTime,
    formatPace: formatPace,
    paceForUnit: paceForUnit,
    averageSpeedKmh: averageSpeedKmh,
    speedMs: speedMs,
    paceSecPerKm: paceSecPerKm,
    progressionPercent: progressionPercent,
    passageTimes: passageTimes,
    sortSplits: sortSplits,
    segmentTimes: segmentTimes,
    halfComparison: halfComparison,
    validateSplits: validateSplits,
    validatePerformanceInput: validatePerformanceInput,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
