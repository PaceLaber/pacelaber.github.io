/*
 * PaceLab — Stockage local (storage.js)
 * ------------------------------------------------------------
 * Toutes les données restent dans le navigateur (LocalStorage).
 * Aucun serveur, aucun compte, aucune donnée envoyée.
 */
(function (global) {
  "use strict";

  var Calc = global.PaceLabCalc;

  var PERFS_KEY = "pacelab.perfs.v1";
  var SETTINGS_KEY = "pacelab.settings.v1";
  var GOALS_KEY = "pacelab.goals.v1";
  var APP_NAME = "PaceLab";
  var APP_VERSION = 1;

  var DEFAULT_SETTINGS = {
    pseudo: "Athlète",
    paceUnit: "km", // "km" ou "400"
    showHundredths: true,
    defaultDistance: 800,
  };

  function round2(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  function makeId() {
    return "p_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- Performances ---------- */

  function loadPerformances() {
    try {
      var raw = global.localStorage.getItem(PERFS_KEY);
      if (!raw) return [];
      var data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data.filter(function (p) {
        return p && typeof p === "object" && typeof p.id === "string";
      });
    } catch (e) {
      return [];
    }
  }

  function savePerformances(list) {
    try {
      global.localStorage.setItem(PERFS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getPerformance(id) {
    var list = loadPerformances();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function addPerformance(input) {
    var list = loadPerformances();
    var now = new Date().toISOString();
    var perf = {
      id: makeId(),
      distance: Number(input.distance),
      timeSec: round2(Number(input.timeSec)),
      date: input.date,
      type: input.type,
      splits: Calc.sortSplits(input.splits || []).map(function (s) {
        return { distance: s.distance, timeSec: round2(s.timeSec) };
      }),
      comment: String(input.comment || "").trim().slice(0, 300),
      demo: !!input.demo,
      createdAt: input.createdAt || now,
      updatedAt: now,
    };
    list.push(perf);
    savePerformances(list);
    return perf;
  }

  function updatePerformance(id, patch) {
    var list = loadPerformances();
    var found = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        var item = list[i];
        if (patch.distance !== undefined) item.distance = Number(patch.distance);
        if (patch.timeSec !== undefined) item.timeSec = round2(Number(patch.timeSec));
        if (patch.date !== undefined) item.date = patch.date;
        if (patch.type !== undefined) item.type = patch.type;
        if (patch.comment !== undefined) item.comment = String(patch.comment || "").trim().slice(0, 300);
        if (patch.splits !== undefined) {
          item.splits = Calc.sortSplits(patch.splits).map(function (s) {
            return { distance: s.distance, timeSec: round2(s.timeSec) };
          });
        }
        if (patch.demo !== undefined) item.demo = !!patch.demo;
        item.updatedAt = new Date().toISOString();
        found = item;
        break;
      }
    }
    if (found) savePerformances(list);
    return found;
  }

  function deletePerformance(id) {
    var list = loadPerformances();
    var next = list.filter(function (p) {
      return p.id !== id;
    });
    savePerformances(next);
    return next.length !== list.length;
  }

  function deleteDemoData() {
    var list = loadPerformances();
    var next = list.filter(function (p) {
      return !p.demo;
    });
    savePerformances(next);
    return list.length - next.length;
  }

  function deleteAllPerformances() {
    savePerformances([]);
  }

  /* ---------- Préférences ---------- */

  function loadSettings() {
    var out = {
      pseudo: DEFAULT_SETTINGS.pseudo,
      paceUnit: DEFAULT_SETTINGS.paceUnit,
      showHundredths: DEFAULT_SETTINGS.showHundredths,
      defaultDistance: DEFAULT_SETTINGS.defaultDistance,
    };
    try {
      var raw = global.localStorage.getItem(SETTINGS_KEY);
      if (!raw) return out;
      var data = JSON.parse(raw);
      if (data && typeof data === "object") {
        if (typeof data.pseudo === "string" && data.pseudo.trim()) out.pseudo = data.pseudo.trim().slice(0, 24);
        if (data.paceUnit === "km" || data.paceUnit === "400") out.paceUnit = data.paceUnit;
        if (typeof data.showHundredths === "boolean") out.showHundredths = data.showHundredths;
        if (Calc.DISTANCES.indexOf(Number(data.defaultDistance)) !== -1) out.defaultDistance = Number(data.defaultDistance);
      }
    } catch (e) {
      /* réglages illisibles : on garde les valeurs par défaut */
    }
    return out;
  }

  function saveSettings(patch) {
    var next = loadSettings();
    if (patch && typeof patch === "object") {
      for (var key in patch) {
        if (Object.prototype.hasOwnProperty.call(patch, key)) next[key] = patch[key];
      }
    }
    try {
      global.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch (e) {
      /* stockage indisponible */
    }
    return next;
  }

  /* ---------- Objectifs sportifs ----------
   * Un objectif par distance : { targetSec: chrono cible, date: échéance ou "" }.
   * Stockés à part des performances pour ne jamais les confondre.
   */

  function sanitizeGoals(raw) {
    var out = {};
    if (!raw || typeof raw !== "object") return out;
    for (var i = 0; i < Calc.DISTANCES.length; i++) {
      var d = Calc.DISTANCES[i];
      var g = raw[d];
      if (!g || typeof g !== "object") continue;
      var t = Number(g.targetSec);
      if (!Number.isFinite(t) || t <= 0 || t > 3600) continue;
      var date = typeof g.date === "string" && g.date && Calc.isRealDate(g.date) ? g.date : "";
      out[d] = { targetSec: round2(t), date: date };
    }
    return out;
  }

  function loadGoals() {
    try {
      var raw = global.localStorage.getItem(GOALS_KEY);
      if (!raw) return {};
      return sanitizeGoals(JSON.parse(raw));
    } catch (e) {
      return {};
    }
  }

  function saveGoals(goals) {
    var clean = sanitizeGoals(goals);
    try {
      global.localStorage.setItem(GOALS_KEY, JSON.stringify(clean));
    } catch (e) {
      /* stockage indisponible */
    }
    return clean;
  }

  function setGoal(distance, input) {
    var d = Number(distance);
    if (Calc.DISTANCES.indexOf(d) === -1 || !input) return null;
    var goals = loadGoals();
    goals[d] = {
      targetSec: round2(Number(input.targetSec)),
      date: input.date && Calc.isRealDate(input.date) ? input.date : "",
    };
    saveGoals(goals);
    return goals[d];
  }

  function removeGoal(distance) {
    var d = Number(distance);
    var goals = loadGoals();
    if (!goals[d]) return false;
    delete goals[d];
    saveGoals(goals);
    return true;
  }

  /* ---------- Export / Import ---------- */

  function exportJSON() {
    return JSON.stringify(
      {
        app: APP_NAME,
        version: APP_VERSION,
        exportedAt: new Date().toISOString(),
        settings: loadSettings(),
        goals: loadGoals(),
        performances: loadPerformances(),
      },
      null,
      2
    );
  }

  function csvCell(value) {
    var s = value === null || value === undefined ? "" : String(value);
    if (/[";\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(perfs) {
    var list = perfs || loadPerformances();
    var rows = [["id", "distance_m", "temps_s", "temps", "date", "type", "commentaire", "intermediaires", "demo"]];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var splits = Calc.sortSplits(p.splits || []).map(function (s) {
        return s.distance + ":" + Calc.formatTime(s.timeSec);
      }).join("|");
      rows.push([
        p.id,
        p.distance,
        round2(Number(p.timeSec)).toFixed(2),
        Calc.formatTime(Number(p.timeSec), true),
        p.date,
        p.type,
        p.comment || "",
        splits,
        p.demo ? "oui" : "non",
      ]);
    }
    return rows.map(function (row) {
      return row.map(csvCell).join(";");
    }).join("\r\n");
  }

  /*
   * Importe une sauvegarde JSON.
   * - ignore les identifiants déjà présents ;
   * - valide chaque performance avec le moteur de calcul ;
   * - retourne un rapport lisible.
   */
  function importJSON(text) {
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      return { ok: false, error: "Le fichier n'est pas un JSON valide.", imported: 0, skipped: 0, messages: [], goalsImported: 0 };
    }

    var list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.performances) ? parsed.performances : null;
    if (!list) {
      return { ok: false, error: "Ce fichier n'est pas une sauvegarde PaceLab (liste « performances » introuvable).", imported: 0, skipped: 0, messages: [], goalsImported: 0 };
    }

    var current = loadPerformances();
    var existingIds = {};
    for (var i = 0; i < current.length; i++) existingIds[current[i].id] = true;

    var imported = 0;
    var skipped = 0;
    var messages = [];

    for (var j = 0; j < list.length; j++) {
      var raw = list[j];
      var n = j + 1;
      if (!raw || typeof raw !== "object") {
        skipped++;
        messages.push("Entrée " + n + " ignorée : format illisible.");
        continue;
      }
      var timeSec = Number(raw.timeSec);
      if (!Number.isFinite(timeSec) && typeof raw.time === "string") {
        var parsedTime = Calc.parseTime(raw.time);
        if (parsedTime.ok) timeSec = parsedTime.seconds;
      }
      var splits = Array.isArray(raw.splits) ? raw.splits : [];
      var cleanSplits = [];
      var splitBad = false;
      for (var k = 0; k < splits.length; k++) {
        var sp = splits[k];
        if (!sp || !Number.isFinite(Number(sp.distance)) || !Number.isFinite(Number(sp.timeSec))) {
          splitBad = true;
          break;
        }
        cleanSplits.push({ distance: Number(sp.distance), timeSec: round2(Number(sp.timeSec)) });
      }
      if (splitBad) {
        skipped++;
        messages.push("Entrée " + n + " ignorée : temps intermédiaires illisibles.");
        continue;
      }

      var input = {
        distance: Number(raw.distance),
        timeSec: round2(timeSec),
        date: raw.date,
        type: raw.type || "course",
        splits: cleanSplits,
        comment: typeof raw.comment === "string" ? raw.comment.slice(0, 300) : "",
      };
      var check = Calc.validatePerformanceInput(input);
      if (!check.ok) {
        skipped++;
        messages.push("Entrée " + n + " ignorée : " + check.errors[0]);
        continue;
      }

      var id = typeof raw.id === "string" && raw.id ? raw.id : makeId();
      if (existingIds[id]) {
        skipped++;
        messages.push("Entrée " + n + " ignorée : identifiant déjà présent (" + id + ").");
        continue;
      }

      var now = new Date().toISOString();
      current.push({
        id: id,
        distance: input.distance,
        timeSec: input.timeSec,
        date: input.date,
        type: input.type,
        splits: Calc.sortSplits(input.splits),
        comment: input.comment.trim(),
        demo: !!raw.demo,
        createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
        updatedAt: now,
      });
      existingIds[id] = true;
      imported++;
    }

    if (imported > 0) savePerformances(current);

    /* Objectifs sportifs éventuels : fusionnés avec ceux déjà enregistrés. */
    var goalsImported = 0;
    if (!Array.isArray(parsed) && parsed && parsed.goals && typeof parsed.goals === "object") {
      var incoming = sanitizeGoals(parsed.goals);
      var currentGoals = loadGoals();
      for (var gd in incoming) {
        if (Object.prototype.hasOwnProperty.call(incoming, gd)) {
          currentGoals[gd] = incoming[gd];
          goalsImported++;
        }
      }
      if (goalsImported > 0) saveGoals(currentGoals);
    }

    return { ok: true, imported: imported, skipped: skipped, messages: messages, goalsImported: goalsImported };
  }

  /* ---------- Données de démonstration ---------- */

  function daysAgoISO(days) {
    var d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - days);
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  /*
   * Crée des performances fictives marquées demo: true.
   * Elles ne sont jamais chargées automatiquement : l'utilisateur
   * doit cliquer sur « Charger les données de démonstration ».
   */
  function makeDemoPerformances() {
    var seed = [
      { d: 620, distance: 800, time: "2:12.40", type: "course", comment: "Début de saison — manque de rythme sur la fin.", splits: [["400", "1:04.80"]] },
      { d: 560, distance: 1500, time: "4:46.10", type: "course", comment: "Bonne gestion jusqu'aux 1 000 m.", splits: [["400", "1:14.80"], ["800", "2:31.20"], ["1200", "3:48.60"]] },
      { d: 470, distance: 1000, time: "2:58.20", type: "chrono", comment: "Test de reprise.", splits: [["200", "34.60"], ["400", "70.10"], ["600", "106.80"], ["800", "142.90"]] },
      { d: 430, distance: 3000, time: "10:05.00", type: "course", comment: "Course de fin de saison.", splits: [["400", "78.40"], ["800", "157.80"], ["1200", "238.00"], ["1600", "318.50"], ["2000", "399.00"], ["2400", "479.20"], ["2800", "559.20"]] },
      { d: 380, distance: 400, time: "52.80", type: "course", comment: "Première course sur 400 m.", splits: [["200", "25.60"]] },
      { d: 210, distance: 800, time: "2:08.90", type: "course", comment: "Meilleure gestion du deuxième tour.", splits: [["200", "31.60"], ["400", "63.40"], ["600", "96.20"]] },
      { d: 180, distance: 1500, time: "4:44.30", type: "chrono", comment: "Séance de test.", splits: [["400", "72.40"], ["800", "146.60"], ["1200", "219.80"]] },
      { d: 120, distance: 2000, time: "6:32.00", type: "chrono", comment: "", splits: [["400", "74.80"], ["800", "152.00"], ["1200", "230.40"], ["1600", "309.00"]] },
      { d: 35, distance: 1500, time: "4:33.50", type: "course", comment: "Passage aux 1 200 trop lent, belle fin.", splits: [["400", "71.50"], ["800", "145.20"], ["1200", "219.60"]] },
      { d: 20, distance: 800, time: "2:03.80", type: "course", comment: "Record personnel !", splits: [["200", "30.20"], ["400", "61.50"], ["600", "93.40"]] },
      { d: 15, distance: 400, time: "51.42", type: "chrono", comment: "Chrono-test sans intermédiaires.", splits: [] },
      { d: 8, distance: 3000, time: "9:42.50", type: "course", comment: "Dernier tour rapide.", splits: [["400", "77.20"], ["800", "155.00"], ["1200", "233.20"], ["1600", "311.80"], ["2000", "390.20"], ["2400", "468.30"], ["2800", "545.80"]] },
      { d: 3, distance: 1000, time: "2:51.60", type: "chrono", comment: "Progression confirmée sur 1 000 m.", splits: [["200", "33.20"], ["400", "67.40"], ["600", "102.60"], ["800", "137.20"]] },
    ];

    var out = [];
    for (var i = 0; i < seed.length; i++) {
      var item = seed[i];
      var t = Calc.parseTime(item.time);
      var splits = [];
      for (var j = 0; j < item.splits.length; j++) {
        var st = Calc.parseTime(item.splits[j][1]);
        splits.push({ distance: Number(item.splits[j][0]), timeSec: st.ok ? st.seconds : 0 });
      }
      out.push({
        id: "demo_" + (i + 1),
        distance: item.distance,
        timeSec: t.ok ? t.seconds : 0,
        date: daysAgoISO(item.d),
        type: item.type,
        splits: splits,
        comment: item.comment,
        demo: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    return out;
  }

  /* Ajoute les données de démo (remplace les anciennes données de démo). */
  function loadDemoData() {
    var list = loadPerformances().filter(function (p) {
      return !p.demo;
    });
    var demo = makeDemoPerformances();
    savePerformances(list.concat(demo));
    return demo.length;
  }

  global.PaceLabStorage = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    loadPerformances: loadPerformances,
    getPerformance: getPerformance,
    addPerformance: addPerformance,
    updatePerformance: updatePerformance,
    deletePerformance: deletePerformance,
    deleteDemoData: deleteDemoData,
    deleteAllPerformances: deleteAllPerformances,
    loadSettings: loadSettings,
    saveSettings: saveSettings,
    loadGoals: loadGoals,
    setGoal: setGoal,
    removeGoal: removeGoal,
    exportJSON: exportJSON,
    toCSV: toCSV,
    importJSON: importJSON,
    makeDemoPerformances: makeDemoPerformances,
    loadDemoData: loadDemoData,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
