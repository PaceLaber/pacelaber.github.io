/*
 * PaceLab — Interface (app.js)
 * ------------------------------------------------------------
 * Contrôleur de l'application :
 *  - navigation entre les 6 pages (hash routing)
 *  - rendu dynamique (dashboard, calculateur, performance, analyse, historique, paramètres)
 *  - formulaires (ajout / modification / suppression)
 *  - dialogues de confirmation et notifications
 *
 * Les calculs sont dans calc.js et analysis.js, le stockage dans storage.js.
 */
(function () {
  "use strict";

  var Calc = window.PaceLabCalc;
  var Analysis = window.PaceLabAnalysis;
  var Store = window.PaceLabStorage;
  var Charts = window.PaceLabCharts;

  var DISTANCES = Calc.DISTANCES;
  var ROUTES = ["dashboard", "calculateur", "performance", "analyse", "historique", "parametres"];
  var TITLES = {
    dashboard: "Dashboard",
    calculateur: "Calculateur",
    performance: "Performance",
    analyse: "Analyse de course",
    historique: "Historique",
    parametres: "Paramètres",
  };

  /* ---------- Petits utilitaires ---------- */

  function $(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function distLabel(d) {
    return String(d).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " m";
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return (n > 0 ? "+" : "") + n.toFixed(1) + " %";
  }

  function fmtSigned(n, digits) {
    var d = digits === undefined ? 2 : digits;
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return (n > 0 ? "+" : "") + n.toFixed(d);
  }

  function parseISO(iso) {
    var p = String(iso).split("-").map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1, 12, 0, 0);
  }

  function todayISO() {
    return Calc.localTodayISO();
  }

  function shiftDaysISO(days) {
    var d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  function formatDateFr(iso) {
    try {
      return parseISO(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    } catch (e) {
      return String(iso || "");
    }
  }

  function formatDateShort(iso) {
    try {
      return parseISO(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" });
    } catch (e) {
      return String(iso || "");
    }
  }

  function formatTodayLong() {
    var s = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function formatDateCompact(iso) {
    try {
      return parseISO(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
    } catch (e) {
      return String(iso || "");
    }
  }

  /* "aujourd'hui", "hier", "il y a 3 jours" ou "le 12 novembre 2026". */
  function relativeDay(iso) {
    try {
      var today = parseISO(todayISO());
      var d = parseISO(iso);
      var diff = Math.round((today - d) / 86400000);
      if (diff === 0) return "aujourd'hui";
      if (diff === 1) return "hier";
      if (diff > 1 && diff <= 30) return "il y a " + diff + " jours";
      return "le " + formatDateFr(iso);
    } catch (e) {
      return String(iso || "");
    }
  }

  function capitalize(text) {
    var s = String(text || "");
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function initials(name) {
    var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "AT";
    var out = "";
    for (var i = 0; i < Math.min(parts.length, 2); i++) out += parts[i].charAt(0).toUpperCase();
    return out || "AT";
  }

  function greetingWord() {
    var h = new Date().getHours();
    return h >= 5 && h < 18 ? "Bonjour" : "Bonsoir";
  }

  function allSortedDesc(list) {
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (a.createdAt || "") < (b.createdAt || "") ? 1 : -1;
    });
  }

  function allSortedAsc(list) {
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return (a.createdAt || "") < (b.createdAt || "") ? -1 : 1;
    });
  }

  function bestByDistance(list) {
    var map = {};
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (!map[p.distance] || p.timeSec < map[p.distance].timeSec) map[p.distance] = p;
    }
    return map;
  }

  function typeTagClass(type) {
    return type === "course" ? "tag-blue" : type === "chrono" ? "tag-turq" : "tag-muted";
  }

  function statTile(label, value, sub, valueClass, unit) {
    return (
      '<div class="stat"><p class="stat-label">' + esc(label) + '</p>' +
      '<div class="stat-value ' + (valueClass || "") + '">' + esc(String(value)) + (unit ? '<span class="unit">' + esc(unit) + "</span>" : "") + "</div>" +
      (sub ? '<p class="stat-sub">' + esc(sub) + "</p>" : "") +
      "</div>"
    );
  }

  var ICONS = {
    plus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    pulse: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h4l2.5-7 4 14 2.5-7H22"/></svg>',
    calc: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 7h8M8 12h2M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/></svg>',
    analyse: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h4l2.5-7 4 14 2.5-7H22"/></svg>',
    history: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    trend: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>',
    track: '<svg viewBox="0 0 24 24" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 19V10.8A5.3 5.3 0 0 1 10.8 5.5H19"/><path d="M9.8 19v-6.7A2.5 2.5 0 0 1 12.3 9.8H19" opacity=".72"/><circle cx="18.7" cy="17.2" r="1.5" fill="currentColor" stroke="none"/></svg>',
    arrow: '<svg class="qa-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>',
    toastOk: '<svg class="toast-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>',
    toastErr: '<svg class="toast-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>',
  };

  /* ---------- État de l'interface ---------- */

  var settings = Store.loadSettings();
  var performances = Store.loadPerformances();
  var goals = Store.loadGoals();
  var activeRoute = "dashboard";

  var dashDistance = null;
  var perfDistance = null;
  var perfMetric = "time";
  var analysisId = null;
  var analysisCompareId = "";
  var analysisEditor = false;
  var analysisStep = "200";
  var analysisSplitValues = {};

  var pfEditingId = null;
  var pfStep = "none";
  var pfSplitValues = {};

  function refreshData() {
    settings = Store.loadSettings();
    performances = Store.loadPerformances();
    goals = Store.loadGoals();
    var pseudoEl = $("side-pseudo");
    if (pseudoEl) {
      pseudoEl.textContent = settings.pseudo;
      $("side-avatar").textContent = initials(settings.pseudo);
    }
  }

  function fmtTime(sec) {
    return Calc.formatTime(sec, settings.showHundredths);
  }

  function fmtPace(secPerKm) {
    return Calc.formatPace(Calc.paceForUnit(secPerKm, settings.paceUnit));
  }

  function paceUnitLabel() {
    return settings.paceUnit === "400" ? "/400 m" : "/km";
  }

  /* ---------- Notifications, confirmation, téléchargement ---------- */

  function toast(message, type) {
    var box = $("toasts");
    while (box.children.length >= 3) box.removeChild(box.firstChild);
    var el = document.createElement("div");
    var isError = type === "error";
    el.className = "toast" + (isError ? " toast-error" : "");
    el.setAttribute("role", isError ? "alert" : "status");
    el.innerHTML = (isError ? ICONS.toastErr : ICONS.toastOk) + "<span>" + esc(message) + "</span>";
    box.appendChild(el);
    setTimeout(function () {
      el.classList.add("toast-out");
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 260);
    }, 3400);
  }

  var confirmResolve = null;

  function askConfirm(options) {
    return new Promise(function (resolve) {
      confirmResolve = resolve;
      $("confirm-title").textContent = options.title || "Confirmer";
      $("confirm-message").textContent = options.message || "";
      var okBtn = $("confirm-ok");
      okBtn.textContent = options.confirmLabel || "Confirmer";
      okBtn.className = "btn " + (options.danger === false ? "btn-primary" : "btn-danger");
      $("confirmDialog").showModal();
    });
  }

  function settleConfirm(value) {
    var resolve = confirmResolve;
    confirmResolve = null;
    if ($("confirmDialog").open) $("confirmDialog").close();
    if (resolve) resolve(value);
  }

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function exportJSONFile() {
    refreshData();
    downloadFile("pacelab-sauvegarde-" + todayISO() + ".json", Store.exportJSON(), "application/json");
    toast("Sauvegarde JSON téléchargée (" + performances.length + " performance" + (performances.length > 1 ? "s" : "") + ").");
  }

  function exportCSVFile() {
    refreshData();
    if (!performances.length) {
      toast("Aucune performance à exporter pour le moment.", "error");
      return;
    }
    downloadFile("pacelab-performances-" + todayISO() + ".csv", "\uFEFF" + Store.toCSV(performances), "text/csv;charset=utf-8");
    toast("Export CSV téléchargé (" + performances.length + " performance" + (performances.length > 1 ? "s" : "") + ").");
  }

  /* ---------- Barre latérale mobile ---------- */

  function openSidebar() {
    $("appShell").classList.add("sidebar-open");
    $("sidebarOverlay").hidden = false;
    $("menuBtn").setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
  }

  function closeSidebar() {
    $("appShell").classList.remove("sidebar-open");
    $("sidebarOverlay").hidden = true;
    $("menuBtn").setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  }

  /* ---------- Navigation ---------- */

  function currentRoute() {
    var h = location.hash.replace(/^#\/?/, "").split("?")[0];
    return ROUTES.indexOf(h) !== -1 ? h : "dashboard";
  }

  function navigate(route) {
    var target = "#/" + route;
    if (location.hash === target) {
      closeSidebar();
      renderActive();
      window.scrollTo(0, 0);
    } else {
      location.hash = target;
    }
  }

  function onRoute() {
    activeRoute = currentRoute();
    closeSidebar();
    ROUTES.forEach(function (r) {
      $("view-" + r).hidden = r !== activeRoute;
    });
    var links = document.querySelectorAll(".nav-link");
    for (var i = 0; i < links.length; i++) {
      var on = links[i].getAttribute("data-route") === activeRoute;
      links[i].classList.toggle("active", on);
      if (on) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    }
    document.title = TITLES[activeRoute] + " — PaceLab";
    renderActive();
    window.scrollTo(0, 0);
  }

  function renderActive() {
    refreshData();
    if (activeRoute === "dashboard") renderDashboard();
    else if (activeRoute === "calculateur") renderCalculateur();
    else if (activeRoute === "performance") renderPerformance();
    else if (activeRoute === "analyse") renderAnalyse();
    else if (activeRoute === "historique") renderHistorique();
    else if (activeRoute === "parametres") renderParametres();
  }

  function emptyStateHTML(title, text, actionsHtml) {
    return (
      '<article class="card empty-state">' +
      '<div class="empty-icon" aria-hidden="true">' + ICONS.pulse + "</div>" +
      "<h2>" + esc(title) + "</h2><p>" + esc(text) + "</p>" +
      '<div class="empty-actions">' + actionsHtml + "</div></article>"
    );
  }

  var ADD_BTN = '<button class="btn btn-primary" type="button" data-action="add-perf">' + ICONS.plus + " Ajouter une performance</button>";
  var DEMO_BTN = '<button class="btn btn-ghost" type="button" data-action="load-demo">Voir avec des données de démo</button>';

  /* ============================================================
     A. DASHBOARD
     ============================================================ */

  function quickActionsHTML() {
    return (
      '<article class="card quick-card"><div class="card-head"><div><p class="card-kicker">Raccourcis</p><h2>Accès rapides</h2></div></div>' +
      '<div class="quick-list">' +
      '<button type="button" class="quick-action" data-action="go" data-route="calculateur"><span class="qa-icon">' + ICONS.calc + '</span><span class="qa-text"><strong>Calculateur d\'allure</strong><small>Vitesse, passages et objectif</small></span>' + ICONS.arrow + "</button>" +
      '<button type="button" class="quick-action" data-action="go" data-route="analyse"><span class="qa-icon turq">' + ICONS.analyse + '</span><span class="qa-text"><strong>Analyse de course</strong><small>Régularité et portions</small></span>' + ICONS.arrow + "</button>" +
      '<button type="button" class="quick-action" data-action="go" data-route="historique"><span class="qa-icon">' + ICONS.history + '</span><span class="qa-text"><strong>Historique complet</strong><small>Toutes tes performances</small></span>' + ICONS.arrow + "</button>" +
      "</div></article>"
    );
  }

  /* ============================================================
     OBJECTIFS SPORTIFS
     ============================================================ */

  function validateGoalInput(distance, rawTime, dateStr) {
    var errors = [];
    var parsed = Calc.parseTime(rawTime);
    if (!parsed.ok) {
      errors.push(parsed.error);
      return { ok: false, errors: errors, targetSec: null };
    }
    var t = parsed.seconds;
    var minSec = distance / Calc.MAX_SPEED_MS;
    var maxSec = distance / Calc.MIN_SPEED_MS;
    if (t < minSec) {
      errors.push("Ce chrono paraît trop rapide pour un " + distLabel(distance) + " (minimum plausible : " + Calc.formatTime(minSec) + ").");
    } else if (t > maxSec) {
      errors.push("Ce chrono paraît trop lent pour un " + distLabel(distance) + " (maximum plausible : " + Calc.formatTime(maxSec) + ").");
    }
    if (dateStr) {
      if (!Calc.isRealDate(dateStr)) errors.push("L'échéance n'est pas une date valide.");
      else if (dateStr < todayISO()) errors.push("L'échéance doit être aujourd'hui ou une date à venir.");
    }
    return { ok: errors.length === 0, errors: errors, targetSec: t };
  }

  /*
   * Suivi d'un objectif : uniquement avec les performances RÉELLES.
   * Les données de démo ne comptent jamais dans un objectif personnel.
   */
  function goalProgress(distance, goal) {
    var list = allSortedAsc(performances.filter(function (p) {
      return !p.demo && Number(p.distance) === Number(distance);
    }));
    if (!list.length) return { hasPerf: false, targetSec: goal.targetSec };
    var first = list[0];
    var best = list[0];
    for (var i = 1; i < list.length; i++) if (list[i].timeSec < best.timeSec) best = list[i];
    var target = goal.targetSec;
    var reached = best.timeSec <= target;
    var remaining = Math.max(0, Calc.fromCs(Calc.toCs(best.timeSec) - Calc.toCs(target)));
    var pct = 0;
    if (reached || first.timeSec <= target) pct = 100;
    else if (first.timeSec > target) {
      pct = ((first.timeSec - best.timeSec) / (first.timeSec - target)) * 100;
      pct = Math.max(0, Math.min(100, pct));
    }
    return {
      hasPerf: true,
      first: first,
      best: best,
      reached: reached,
      remaining: remaining,
      pct: Math.round(pct),
      count: list.length,
    };
  }

  function goalDeadlineText(goal, reached) {
    if (!goal.date || reached) return "";
    var today = todayISO();
    if (goal.date < today) return "Échéance dépassée (" + formatDateFr(goal.date) + ").";
    var diffDays = Math.round((parseISO(goal.date) - parseISO(today)) / 86400000);
    if (diffDays === 0) return "Échéance : aujourd'hui.";
    return "Échéance : " + formatDateFr(goal.date) + " (dans " + diffDays + " jour" + (diffDays > 1 ? "s" : "") + ").";
  }

  function goalItemHTML(d) {
    var g = goals[d];
    var prog = goalProgress(d, g);
    var targetTxt = fmtTime(g.targetSec);
    if (!prog.hasPerf) {
      return (
        '<li class="goal-item">' +
        '<div class="goal-top"><span class="goal-distance">' + distLabel(d) + '</span><span class="goal-values">Objectif <span class="goal-target">' + targetTxt + "</span></span></div>" +
        '<div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Progression vers l\'objectif"><span class="goal-fill" style="width:0%"></span></div>' +
        '<p class="goal-none">Ajoute un chrono réel sur ' + distLabel(d) + " pour suivre cet objectif.</p>" +
        "</li>"
      );
    }
    var meta;
    if (prog.reached) {
      meta = '<span class="goal-reached">' + ICONS.check + " Objectif atteint</span>";
    } else {
      meta = "Encore " + prog.remaining.toFixed(2) + " s à gagner";
      if (prog.count > 1) meta += " · " + prog.pct + " % du chemin depuis ton premier chrono (" + fmtTime(prog.first.timeSec) + ")";
    }
    var deadline = goalDeadlineText(g, prog.reached);
    return (
      '<li class="goal-item' + (prog.reached ? " is-reached" : "") + '">' +
      '<div class="goal-top"><span class="goal-distance">' + distLabel(d) + "</span>" +
      '<span class="goal-values"><strong>' + fmtTime(prog.best.timeSec) + '</strong> → <span class="goal-target">' + targetTxt + "</span></span></div>" +
      '<div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + prog.pct + '" aria-label="Progression vers l\'objectif"><span class="goal-fill" style="width:' + prog.pct + '%"></span></div>' +
      '<p class="goal-meta">' + meta + (deadline ? " · " + esc(deadline) : "") + "</p>" +
      "</li>"
    );
  }

  function goalsCardHTML() {
    var keys = DISTANCES.filter(function (d) { return !!goals[d]; });
    var hasGoals = keys.length > 0;
    var body;
    if (!hasGoals) {
      body =
        '<div class="goal-empty"><p>Aucun objectif défini. Choisis un chrono cible pour visualiser l\'écart avec ton record et le chemin parcouru.</p>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="open-goal">Définir mon premier objectif</button></div>';
    } else {
      body = '<ul class="goal-list">' + keys.map(goalItemHTML).join("") + "</ul>";
    }
    return (
      '<article class="card goals-card"><div class="card-head"><div><p class="card-kicker">Objectifs</p><h2>Ta feuille de route</h2></div>' +
      (hasGoals ? '<button class="btn btn-ghost btn-sm" type="button" data-action="open-goal">Gérer</button>' : "") +
      "</div>" + body + "</article>"
    );
  }

  var goalDialogDistance = null;

  function syncGoalDialogFields(distance) {
    var g = goals[distance];
    $("goal-distance").value = String(distance);
    $("goal-time").value = g ? fmtTime(g.targetSec) : "";
    $("goal-date").value = g && g.date ? g.date : "";
    $("goal-delete").hidden = !g;
    $("goal-title").textContent = g ? "Modifier l'objectif" : "Définir un objectif";
    $("goal-error").hidden = true;
    $("goal-hint").className = "field-hint";
    $("goal-hint").textContent = "Exemples : 2:00 · 4:15,50";
    goalDialogDistance = distance;
  }

  function openGoalDialog(prefill) {
    prefill = prefill || {};
    var d = prefill.distance && DISTANCES.indexOf(Number(prefill.distance)) !== -1 ? Number(prefill.distance) : settings.defaultDistance;
    if (prefill.targetText) {
      syncGoalDialogFields(d);
      $("goal-time").value = prefill.targetText;
    } else if (goals[d] || prefill.distance) {
      syncGoalDialogFields(d);
    } else {
      var withGoal = DISTANCES.filter(function (x) { return !!goals[x]; });
      syncGoalDialogFields(withGoal.length ? withGoal[0] : d);
    }
    $("goalDialog").showModal();
    $("goal-time").focus();
  }

  function submitGoalForm(event) {
    if (event) event.preventDefault();
    var distance = Number($("goal-distance").value);
    var raw = $("goal-time").value;
    var dateStr = $("goal-date").value;
    var errEl = $("goal-error");
    var check = validateGoalInput(distance, raw, dateStr);
    if (!check.ok) {
      errEl.hidden = false;
      errEl.innerHTML = "<strong>Presque !</strong> " + esc(check.errors.join(" "));
      return;
    }
    Store.setGoal(distance, { targetSec: check.targetSec, date: dateStr });
    refreshData();
    $("goalDialog").close();
    var prog = goalProgress(distance, goals[distance]);
    var msg = "Objectif " + distLabel(distance) + " en " + fmtTime(check.targetSec) + " enregistré.";
    if (prog.hasPerf && prog.reached) msg = "Objectif " + distLabel(distance) + " en " + fmtTime(check.targetSec) + " enregistré — déjà atteint par ton record !";
    toast(msg);
    renderActive();
  }

  async function deleteCurrentGoal() {
    var distance = goalDialogDistance;
    if (!distance || !goals[distance]) return;
    var ok = await askConfirm({
      title: "Supprimer cet objectif ?",
      message: "L'objectif sur " + distLabel(distance) + " (" + fmtTime(goals[distance].targetSec) + ") sera retiré. Tes performances ne changent pas.",
      confirmLabel: "Supprimer l'objectif",
    });
    if (!ok) return;
    Store.removeGoal(distance);
    refreshData();
    $("goalDialog").close();
    toast("Objectif supprimé.");
    renderActive();
  }

  /* ============================================================
     DASHBOARD
     ============================================================ */

  function renderDashboard() {
    refreshData();
    Charts.destroy("chart-dash");
    var cont = $("dash-content");
    var installButtonHTML = paceLabIsInstalled ? "" :
  '<div class="install-app-banner">' +
  '<button type="button" class="btn btn-primary" id="installPaceLabBtn">' +
  '↓ Télécharger PaceLab' +
  '</button>' +
  '</div>';
  '<div class="install-app-banner">' +
  '<button type="button" class="btn btn-primary" id="installPaceLabBtn">' +
  '↓ Télécharger PaceLab' +
  '</button>' +
  '</div>';
    var perfs = performances;
    var demoN = perfs.filter(function (p) { return p.demo; }).length;
    var realN = perfs.length - demoN;
    var sorted = allSortedDesc(perfs);

    $("dash-date").textContent = formatTodayLong();
    $("dash-greeting").textContent = greetingWord() + ", " + settings.pseudo;

    /* Message d'accueil contextuel, construit à partir des données réelles. */
    if (!perfs.length) {
      $("dash-sub").textContent = "Ton espace est prêt. Ajoute une première performance pour lancer ton suivi.";
    } else if (realN === 0) {
      $("dash-sub").textContent = "Tu explores PaceLab avec " + demoN + " performances de démonstration (badge Démo). Ajoute tes propres chronos quand tu veux.";
    } else {
      var latest0 = sorted[0];
      var prevSame0 = null;
      for (var q = 1; q < sorted.length; q++) {
        if (Number(sorted[q].distance) === Number(latest0.distance)) {
          prevSame0 = sorted[q];
          break;
        }
      }
      var subTxt;
      if (prevSame0) {
        var d0 = Calc.fromCs(Calc.toCs(latest0.timeSec) - Calc.toCs(prevSame0.timeSec));
        if (d0 < 0) subTxt = "Dernière perf : " + distLabel(latest0.distance) + " en " + fmtTime(latest0.timeSec) + ", " + Math.abs(d0).toFixed(2) + " s plus rapide que ta précédente sur cette distance.";
        else if (d0 > 0) subTxt = "Dernière perf : " + distLabel(latest0.distance) + " en " + fmtTime(latest0.timeSec) + ", " + d0.toFixed(2) + " s plus lent que ta précédente sur cette distance.";
        else subTxt = "Dernière perf : " + distLabel(latest0.distance) + " en " + fmtTime(latest0.timeSec) + ", identique à ta précédente sur cette distance.";
      } else {
        subTxt = "Dernière perf : " + distLabel(latest0.distance) + " en " + fmtTime(latest0.timeSec) + " (" + relativeDay(latest0.date) + ").";
      }
      if (demoN) subTxt += " " + demoN + " donnée" + (demoN > 1 ? "s" : "") + " de démo incluse" + (demoN > 1 ? "s" : "") + ".";
      $("dash-sub").textContent = subTxt;
    }

    /* État vide élégant et encourageant (aucune fausse donnée). */
    if (!perfs.length) {
      cont.innerHTML =
      installButtonHTML +
      '<article class="card empty-state">' +
        '<div class="empty-icon" aria-hidden="true">' + ICONS.track + "</div>" +
        "<h2>Ta progression commence au premier chrono</h2>" +
        "<p>Ajoute une course, un chrono-test ou une séance. PaceLab calcule ta vitesse, ton allure et tes passages, puis suit tes records et tes objectifs.</p>" +
        '<ul class="empty-points"><li>Courbe de progression</li><li>Records personnels</li><li>Objectifs sportifs</li><li>Analyse de course</li></ul>' +
        '<div class="empty-actions">' + ADD_BTN + DEMO_BTN + "</div></article>" +
        quickActionsHTML();
      return;
    }

    var latest = sorted[0];
    var bests = bestByDistance(perfs);
    var withData = DISTANCES.filter(function (d) { return !!bests[d]; });

    if (withData.indexOf(dashDistance) === -1) {
      dashDistance = withData.indexOf(settings.defaultDistance) !== -1 ? settings.defaultDistance : withData[0];
    }

    /* --- Progression : le graphique est l'élément central --- */
    var list = allSortedAsc(perfs.filter(function (p) { return Number(p.distance) === dashDistance; }));
    var summary = Analysis.summarizeProgression(perfs, dashDistance);
    var insight = summary && summary.summary.length ? summary.summary.join(" ") : "Évolution de tes chronos sur cette distance.";
    var distPills = withData.map(function (d) {
      var on = d === dashDistance;
      return '<button type="button" class="pill' + (on ? " active" : "") + '" data-action="dash-distance" data-distance="' + d + '" aria-pressed="' + on + '">' + esc(distLabel(d)) + "</button>";
    }).join("");
    var chartHtml;
    if (list.length >= 2) {
      chartHtml = '<div class="chart-box"><canvas id="chart-dash" role="img" aria-label="Progression sur ' + esc(distLabel(dashDistance)) + '"></canvas></div>';
    } else {
      chartHtml = '<div class="empty-inline">Ajoute une deuxième performance sur ' + esc(distLabel(dashDistance)) + " pour tracer ta courbe de progression.</div>";
    }
    var chartCard =
      '<article class="card chart-card">' +
      '<div class="card-head"><div><p class="card-kicker">Progression</p><h2>' + esc(distLabel(dashDistance)) + "</h2></div>" +
      '<div class="pills" role="group" aria-label="Choisir une distance">' + distPills + "</div></div>" +
      chartHtml +
      '<p class="chart-insight"><span class="insight-dot" aria-hidden="true"></span>' + esc(insight) + "</p></article>";

    /* --- Dernière performance mise en avant --- */
    var prevSame = null;
    for (var k = 1; k < sorted.length; k++) {
      if (Number(sorted[k].distance) === Number(latest.distance)) {
        prevSame = sorted[k];
        break;
      }
    }
    var deltaHtml = "";
    if (prevSame) {
      var dd = Calc.fromCs(Calc.toCs(latest.timeSec) - Calc.toCs(prevSame.timeSec));
      if (dd < 0) {
        deltaHtml = '<p class="latest-delta is-faster">' + Math.abs(dd).toFixed(2) + " s plus rapide que ta précédente sur " + esc(distLabel(latest.distance)) + " (" + fmtTime(prevSame.timeSec) + ").</p>";
      } else if (dd > 0) {
        deltaHtml = '<p class="latest-delta is-slower">' + dd.toFixed(2) + " s plus lent que ta précédente sur " + esc(distLabel(latest.distance)) + " (" + fmtTime(prevSame.timeSec) + ").</p>";
      } else {
        deltaHtml = '<p class="latest-delta">Même temps que ta précédente sur ' + esc(distLabel(latest.distance)) + " (" + fmtTime(prevSame.timeSec) + ").</p>";
      }
    }
    var latestCard =
      '<article class="card latest-card"><div class="latest-top"><p class="card-kicker">Dernière performance</p>' + (latest.demo ? '<span class="tag tag-demo">Démo</span>' : "") + "</div>" +
      '<div class="latest-time">' + fmtTime(latest.timeSec) + "</div>" +
      '<div class="latest-tags"><span class="tag tag-blue">' + distLabel(latest.distance) + '</span><span class="tag ' + typeTagClass(latest.type) + '">' + esc(Calc.TYPE_LABELS[latest.type] || latest.type) + "</span></div>" +
      '<p class="latest-meta">' + esc(capitalize(relativeDay(latest.date))) + " · Allure " + fmtPace(Calc.paceSecPerKm(latest.distance, latest.timeSec)) + "\u00A0" + paceUnitLabel() + "</p>" +
      deltaHtml +
      '<div class="latest-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="analyse-perf" data-id="' + esc(latest.id) + '">Analyser</button>' +
      '<button type="button" class="btn btn-quiet btn-sm" data-action="edit-perf" data-id="' + esc(latest.id) + '">Modifier</button></div></article>';

    /* --- Records personnels : tuiles cliquables --- */
    var prTiles = DISTANCES.map(function (d) {
      var b = bests[d];
      if (!b) {
        return (
          '<button type="button" class="pr-tile is-empty" data-action="add-perf-for" data-distance="' + d + '" aria-label="Ajouter une performance sur ' + esc(distLabel(d)) + '">' +
          '<span class="pr-top"><span class="pr-distance">' + distLabel(d) + "</span></span>" +
          '<span class="pr-time is-empty">—</span><span class="pr-sub">Ajouter un chrono</span></button>'
        );
      }
      var active = d === dashDistance;
      return (
        '<button type="button" class="pr-tile' + (active ? " is-active" : "") + '" data-action="dash-distance" data-distance="' + d + '" aria-pressed="' + active + '">' +
        '<span class="pr-top"><span class="pr-distance">' + distLabel(d) + "</span>" + (b.demo ? '<span class="tag tag-demo">Démo</span>' : "") + "</span>" +
        '<span class="pr-time">' + fmtTime(b.timeSec) + "</span>" +
        '<span class="pr-sub">' + formatDateCompact(b.date) + " · " + fmtPace(Calc.paceSecPerKm(d, b.timeSec)) + "\u00A0" + paceUnitLabel() + "</span></button>"
      );
    }).join("");
    var prCard =
      '<article class="card pr-card"><div class="card-head"><div><p class="card-kicker">Records</p><h2>Records personnels</h2>' +
      '<p class="card-sub">Ton meilleur temps par distance. Clique une distance pour afficher sa courbe.</p></div></div>' +
      '<div class="pr-grid">' + prTiles + "</div></article>";

    /* --- Dernières performances --- */
    var recent = sorted.slice(0, 5).map(function (p) {
      return (
        '<li class="recent-item"><div class="recent-main">' +
        '<span class="recent-time">' + fmtTime(p.timeSec) + "</span>" +
        '<div class="recent-info"><div class="recent-tags"><span class="tag tag-blue">' + distLabel(p.distance) + "</span>" +
        '<span class="tag ' + typeTagClass(p.type) + '">' + esc(Calc.TYPE_LABELS[p.type] || p.type) + "</span>" +
        (p.demo ? '<span class="tag tag-demo">Démo</span>' : "") + "</div>" +
        '<span class="recent-date">' + esc(relativeDay(p.date)) + " · " + fmtPace(Calc.paceSecPerKm(p.distance, p.timeSec)) + "\u00A0" + paceUnitLabel() + "</span></div></div>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="analyse-perf" data-id="' + esc(p.id) + '">Analyser</button></li>'
      );
    }).join("");
    var recentCard =
      '<article class="card"><div class="card-head"><div><p class="card-kicker">Activité</p><h2>Dernières performances</h2>' +
      '<p class="card-sub">Tes 5 dernières courses enregistrées.</p></div>' +
      '<button type="button" class="link-btn" data-action="go" data-route="historique">Tout voir</button></div>' +
      '<ul class="recent-list">' + recent + "</ul></article>";

    cont.innerHTML =
      installButtonHTML +
      '<div class="dash-grid">' + chartCard + '<div class="dash-side">' + latestCard + goalsCardHTML() + "</div></div>" +
      prCard +
      '<div class="dash-bottom">' + recentCard + quickActionsHTML() + "</div>";
    if (list.length >= 2) {
      Charts.lineChart("chart-dash", {
        labels: list.map(function (p) { return formatDateShort(p.date); }),
        values: list.map(function (p) { return p.timeSec; }),
        xTitle: "Date",
        yTitle: "Temps (m:ss)",
        tooltipTitles: list.map(function (p) {
          return formatDateFr(p.date) + " · " + (Calc.TYPE_LABELS[p.type] || p.type) + (p.demo ? " · Démo" : "");
        }),
        tooltipLines: list.map(function (p) {
          return fmtTime(p.timeSec) + " · " + fmtPace(Calc.paceSecPerKm(p.distance, p.timeSec)) + " " + paceUnitLabel();
        }),
        yTick: function (v) { return Calc.formatTime(v, false); },
      });
    }
  }

  /* ============================================================
     B. CALCULATEUR
     ============================================================ */

  function passageTableHTML(title, passages) {
    return (
      '<div class="table-wrap"><table><thead><tr><th>' + esc(title) + '</th><th class="num">Temps cumulé</th></tr></thead><tbody>' +
      passages.map(function (p) {
        return "<tr><td>" + esc(distLabel(p.distance)) + '</td><td class="num"><strong>' + Calc.formatTime(p.timeSec) + "</strong></td></tr>";
      }).join("") +
      "</tbody></table></div>"
    );
  }

  function readTimeWithHint(inputId, hintId, defaultText) {
    var input = $(inputId);
    var hint = $(hintId);
    var raw = input.value;
    if (!raw.trim()) {
      hint.className = "field-hint";
      hint.textContent = defaultText;
      return null;
    }
    var parsed = Calc.parseTime(raw);
    if (!parsed.ok) {
      hint.className = "field-hint is-error";
      hint.textContent = parsed.error;
      return null;
    }
    hint.className = "field-hint is-ok";
    hint.textContent = "Temps lu : " + Calc.formatTime(parsed.seconds) + " (" + parsed.seconds.toFixed(2) + " s)";
    return parsed.seconds;
  }

  function updateCalc() {
    var distance = Number($("calc-distance").value);
    var res = $("calc-result");
    var t = readTimeWithHint("calc-time", "calc-time-hint", "Exemples : 2:04 · 2:04,56 · 124.5");
    if (t === null) {
      res.innerHTML = '<div class="empty-inline">Saisis un temps pour voir la vitesse, l\'allure et les passages.</div>';
      return;
    }
    var speed = Calc.averageSpeedKmh(distance, t);
    var ms = Calc.speedMs(distance, t);
    var pace = Calc.paceSecPerKm(distance, t);
    var p200 = Calc.passageTimes(distance, t, 200);
    var p400 = Calc.passageTimes(distance, t, 400);
    var altPace = settings.paceUnit === "400"
      ? "soit " + Calc.formatPace(pace) + " /km"
      : "soit " + Calc.formatPace(Calc.paceForUnit(pace, "400")) + " /400 m";

    res.innerHTML =
      '<div class="stat-strip-inset">' +
      statTile("Vitesse moyenne", speed.toFixed(2), "soit " + ms.toFixed(2) + " m/s", "accent-turq", "km/h") +
      statTile("Allure moyenne", fmtPace(pace), altPace, "accent-blue", paceUnitLabel()) +
      statTile("Premier passage (200 m)", Calc.formatTime(p200[0].timeSec), "à allure régulière", "") +
      "</div>" +
      '<div class="grid grid-2">' + passageTableHTML("Tous les 200 m", p200) + passageTableHTML("Tous les 400 m", p400) + "</div>" +
      '<div class="form-actions"><button class="btn btn-primary" type="button" data-action="calc-save">Enregistrer comme performance</button></div>';
  }

  function updateObjective() {
    var distance = Number($("obj-distance").value);
    var res = $("obj-result");
    var t = readTimeWithHint("obj-time", "obj-time-hint", "Exemples : 2:00 · 4:15,50");
    if (t === null) {
      res.innerHTML = '<div class="empty-inline">Saisis un objectif de temps pour connaître l\'allure à tenir.</div>';
      return;
    }
    var speed = Calc.averageSpeedKmh(distance, t);
    var pace = Calc.paceSecPerKm(distance, t);
    var p200 = Calc.passageTimes(distance, t, 200);
    var p400 = Calc.passageTimes(distance, t, 400);
    var best = bestByDistance(performances)[distance];
    var compareLine;
    if (!best) {
      compareLine = "Aucun record enregistré sur " + distLabel(distance) + " pour comparer.";
    } else {
      var diff = Calc.fromCs(Calc.toCs(t) - Calc.toCs(best.timeSec));
      var pct = Calc.progressionPercent(best.timeSec, t);
      var word = diff < 0 ? "plus rapide" : diff > 0 ? "plus lent" : "identique";
      compareLine = diff === 0
        ? "Cet objectif est identique à ton record (" + fmtTime(best.timeSec) + ")."
        : "Ton record sur " + distLabel(distance) + " est de " + fmtTime(best.timeSec) + ". Objectif " + word + " de " + Math.abs(diff).toFixed(2) + " s (" + fmtPct(pct) + ").";
      if (best.demo) compareLine += " Record issu des données de démo.";
    }

    var g = goals[distance];
    var goalAction;
    if (g && Calc.toCs(g.targetSec) === Calc.toCs(t)) {
      goalAction = '<span class="goal-reached">' + ICONS.check + " Objectif enregistré</span>";
    } else {
      goalAction = '<button class="btn btn-ghost btn-sm" type="button" data-action="calc-goal">' + (g ? "Remplacer l'objectif" : "Définir comme objectif") + "</button>";
    }

    res.innerHTML =
      '<div class="stat-strip-inset">' +
      statTile("Allure à tenir", fmtPace(pace), settings.paceUnit === "400" ? "soit " + Calc.formatPace(pace) + " /km" : "soit " + Calc.formatPace(Calc.paceForUnit(pace, "400")) + " /400 m", "accent-blue", paceUnitLabel()) +
      statTile("Vitesse à tenir", speed.toFixed(2), "soit " + Calc.speedMs(distance, t).toFixed(2) + " m/s", "accent-turq", "km/h") +
      statTile("Passage aux 200 m", Calc.formatTime(p200[0].timeSec), "à chaque 200 m", "") +
      "</div>" +
      '<div class="grid grid-2">' + passageTableHTML("Passages tous les 200 m", p200) + passageTableHTML("Passages tous les 400 m", p400) + "</div>" +
      '<div class="result-foot"><p class="chart-note">' + esc(compareLine) + "</p>" + goalAction + "</div>";
  }

  function fillCompareSelects() {
    var perfs = allSortedDesc(performances);
    var selA = $("cmp-a");
    var selB = $("cmp-b");
    var prevA = selA.value;
    var prevB = selB.value;
    var options = perfs.map(function (p) {
      return '<option value="' + esc(p.id) + '">' + esc(formatDateShort(p.date) + " · " + distLabel(p.distance) + " · " + fmtTime(p.timeSec) + (p.demo ? " · Démo" : "")) + "</option>";
    }).join("");
    selA.innerHTML = options || '<option value="">Aucune performance</option>';
    selB.innerHTML = options || '<option value="">Aucune performance</option>';
    var has = function (id) { return perfs.some(function (p) { return p.id === id; }); };
    if (perfs.length >= 2) {
      /* Par défaut : la paire la plus récente sur une même distance. */
      var aDefault = null;
      var bDefault = null;
      for (var i = 0; i < perfs.length && !aDefault; i++) {
        for (var j = i + 1; j < perfs.length; j++) {
          if (Number(perfs[j].distance) === Number(perfs[i].distance)) {
            bDefault = perfs[i].id;
            aDefault = perfs[j].id;
            break;
          }
        }
      }
      selA.value = has(prevA) ? prevA : aDefault || perfs[1].id;
      selB.value = has(prevB) ? prevB : bDefault || perfs[0].id;
    }
    selA.disabled = perfs.length < 2;
    selB.disabled = perfs.length < 2;
  }

  function updateCompare() {
    var res = $("cmp-result");
    refreshData();
    var perfs = allSortedDesc(performances);
    if (perfs.length < 2) {
      res.innerHTML = '<div class="empty-inline">Ajoute au moins deux performances pour les comparer. <button class="link-btn" type="button" data-action="add-perf">Ajouter une performance</button></div>';
      return;
    }
    var a = null;
    var b = null;
    perfs.forEach(function (p) {
      if (p.id === $("cmp-a").value) a = p;
      if (p.id === $("cmp-b").value) b = p;
    });
    if (!a || !b) {
      res.innerHTML = '<div class="empty-inline">Choisis deux performances à comparer.</div>';
      return;
    }
    if (a.id === b.id) {
      res.innerHTML = '<div class="empty-inline">Choisis deux performances différentes.</div>';
      return;
    }
    if (Number(a.distance) !== Number(b.distance)) {
      res.innerHTML = '<div class="empty-inline">Pour comparer deux performances, choisis la même distance.</div>';
      return;
    }
    var cmp = Analysis.compareRaces(a, b);
    var paceA = Calc.paceSecPerKm(a.distance, a.timeSec);
    var paceB = Calc.paceSecPerKm(b.distance, b.timeSec);
    var deltaClass = cmp.equal ? "" : cmp.faster ? "accent-turq" : "accent-red";
    var progClass = cmp.equal ? "" : cmp.faster ? "accent-turq" : "accent-red";
    var html =
      '<div class="stat-strip-inset">' +
      statTile("Référence A", fmtTime(a.timeSec), formatDateFr(a.date) + (a.demo ? " · Démo" : ""), "") +
      statTile("Nouvelle B", fmtTime(b.timeSec), formatDateFr(b.date) + (b.demo ? " · Démo" : ""), "") +
      statTile("Écart (B − A)", fmtSigned(cmp.timeDeltaSec) + " s", cmp.faster ? "plus rapide" : cmp.equal ? "identique" : "plus lent", deltaClass) +
      statTile("Progression", fmtPct(cmp.progressionPct), "((A − B) / A) × 100", progClass) +
      "</div>" +
      '<p class="chart-note">Allure : ' + fmtPace(paceA) + " " + paceUnitLabel() + " → " + fmtPace(paceB) + " " + paceUnitLabel() +
      " · Vitesse : " + Calc.averageSpeedKmh(a.distance, a.timeSec).toFixed(2) + " → " + Calc.averageSpeedKmh(b.distance, b.timeSec).toFixed(2) + " km/h</p>";

    if (cmp.segmentComparison) {
      html +=
        '<div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Portion</th><th class="num">Référence A</th><th class="num">Nouvelle B</th><th class="num">Écart</th></tr></thead><tbody>' +
        cmp.segmentComparison.map(function (s) {
          return "<tr><td>" + esc(s.label) + '</td><td class="num">' + s.aTimeSec.toFixed(2) + ' s</td><td class="num">' + s.bTimeSec.toFixed(2) + ' s</td><td class="num ' + (s.diffSec < 0 ? "accent-turq" : s.diffSec > 0 ? "accent-red" : "") + '">' + fmtSigned(s.diffSec) + " s</td></tr>";
        }).join("") +
        "</tbody></table></div>";
    } else if (cmp.segmentNote) {
      html += '<div class="note-box">' + esc(cmp.segmentNote) + "</div>";
    }
    res.innerHTML = html;
  }

  function renderCalculateur() {
    refreshData();
    fillCompareSelects();
    updateCalc();
    updateObjective();
    updateCompare();
  }

  function saveCalcAsPerf() {
    var distance = Number($("calc-distance").value);
    var parsed = Calc.parseTime($("calc-time").value);
    if (!parsed.ok) {
      toast(parsed.error, "error");
      return;
    }
    openPerfDialog({ prefill: { distance: distance, timeSec: parsed.seconds } });
  }

  /* ============================================================
     C. PERFORMANCE
     ============================================================ */

  function initPeriodInputs() {
    if (!$("per-a-to").value) {
      $("per-a-to").value = todayISO();
      $("per-a-from").value = shiftDaysISO(-365);
      $("per-b-to").value = shiftDaysISO(-366);
      $("per-b-from").value = shiftDaysISO(-731);
    }
  }

  function periodCardHTML(label, stats) {
    if (!stats.count) {
      return '<div class="period-box"><h3>' + esc(label) + '</h3><p class="period-empty">Aucune performance sur cette période.</p></div>';
    }
    return (
      '<div class="period-box"><h3>' + esc(label) + "</h3>" +
      '<div class="period-best"><span class="period-best-label">Meilleure</span><span class="period-best-time accent-turq">' + fmtTime(stats.best.timeSec) + "</span>" + (stats.best.demo ? '<span class="tag tag-demo">Démo</span>' : "") + "</div>" +
      '<p class="period-meta">' + formatDateFr(stats.best.date) + "</p>" +
      '<p class="period-meta">' + stats.count + " performance" + (stats.count > 1 ? "s" : "") + " · temps moyen " + fmtTime(stats.averageSec) + "</p></div>"
    );
  }

  function updatePeriodComparison() {
    initPeriodInputs();
    var target = $("per-comparison");
    var distance = perfDistance || settings.defaultDistance;
    var comp = Analysis.comparePeriods(
      performances,
      distance,
      $("per-a-from").value,
      $("per-a-to").value,
      $("per-b-from").value,
      $("per-b-to").value
    );
    var list = comp.summary.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    target.innerHTML =
      '<div class="period-grid">' + periodCardHTML("Période A", comp.A) + periodCardHTML("Période B", comp.B) + "</div>" +
      '<ul class="summary-list">' + list + "</ul>" +
      '<p class="chart-note">Comparaison calculée pour le ' + esc(distLabel(distance)) + ".</p>";
  }

  function renderPerformance() {
    refreshData();
    Charts.destroy("chart-perf");
    if (DISTANCES.indexOf(perfDistance) === -1) perfDistance = settings.defaultDistance;

    $("perf-pills").innerHTML = DISTANCES.map(function (d) {
      var on = d === perfDistance;
      var n = performances.filter(function (p) { return Number(p.distance) === d; }).length;
      return '<button type="button" class="pill' + (on ? " active" : "") + '" data-action="perf-distance" data-distance="' + d + '" aria-pressed="' + on + '">' + esc(distLabel(d)) + '<span class="pill-count">' + n + "</span></button>";
    }).join("");

    var list = allSortedAsc(performances.filter(function (p) { return Number(p.distance) === perfDistance; }));
    var best = null;
    for (var i = 0; i < list.length; i++) if (!best || list[i].timeSec < best.timeSec) best = list[i];
    var year = String(new Date().getFullYear());
    var seasonList = list.filter(function (p) { return String(p.date).slice(0, 4) === year; });
    var seasonBest = null;
    for (var j = 0; j < seasonList.length; j++) if (!seasonBest || seasonList[j].timeSec < seasonBest.timeSec) seasonBest = seasonList[j];
    var summary = Analysis.summarizeProgression(performances, perfDistance);
    var pct = summary ? summary.progressionPct : null;
    var pctClass = pct === null || Math.abs(pct) < 0.0001 ? "" : pct > 0 ? "accent-turq" : "accent-red";

    $("perf-kpis").innerHTML =
      statTile("Record personnel", best ? fmtTime(best.timeSec) : "—", best ? formatDateFr(best.date) + (best.demo ? " · Démo" : "") : "Aucune performance sur cette distance", best ? "accent-turq" : "") +
      statTile("Meilleure perf de la saison", seasonBest ? fmtTime(seasonBest.timeSec) : "—", seasonBest ? formatDateFr(seasonBest.date) : "Aucune performance en " + year, seasonBest ? "accent-blue" : "") +
      statTile("Performances", list.length, "sur " + distLabel(perfDistance), "") +
      statTile("Progression", pct === null ? "—" : fmtPct(pct), pct === null ? "Il faut au moins 2 performances" : "de la première à la dernière", pctClass);

    /* Graphique */
    $("perf-metric").value = perfMetric;
    var wrap = $("perf-chart-wrap");
    var emptyEl = $("perf-chart-empty");
    var noteEl = $("perf-chart-note");
    if (!list.length) {
      wrap.hidden = true;
      emptyEl.hidden = false;
      emptyEl.innerHTML = "Aucune performance sur " + esc(distLabel(perfDistance)) + ". Ajoute une performance pour voir ta progression.";
      noteEl.textContent = "";
    } else {
      wrap.hidden = false;
      emptyEl.hidden = true;
      var values = [];
      var lines = [];
      var yTick;
      var metricNote;
      if (perfMetric === "pace") {
        metricNote = "Allure " + paceUnitLabel() + " : plus bas = plus rapide.";
        list.forEach(function (p) {
          var v = Calc.paceForUnit(Calc.paceSecPerKm(p.distance, p.timeSec), settings.paceUnit);
          values.push(Number(v.toFixed(2)));
          lines.push("Allure : " + fmtPace(Calc.paceSecPerKm(p.distance, p.timeSec)) + " " + paceUnitLabel() + " · " + fmtTime(p.timeSec));
        });
        yTick = function (v) { return Calc.formatPace(v); };
      } else if (perfMetric === "speed") {
        metricNote = "Vitesse en km/h : plus haut = plus rapide.";
        list.forEach(function (p) {
          var v = Calc.averageSpeedKmh(p.distance, p.timeSec);
          values.push(Number(v.toFixed(2)));
          lines.push("Vitesse : " + v.toFixed(2) + " km/h · " + fmtTime(p.timeSec));
        });
        yTick = function (v) { return Number(v).toFixed(1); };
      } else {
        metricNote = "Temps : plus bas = plus rapide.";
        list.forEach(function (p) {
          values.push(p.timeSec);
          lines.push(fmtTime(p.timeSec) + " · " + fmtPace(Calc.paceSecPerKm(p.distance, p.timeSec)) + " " + paceUnitLabel());
        });
        yTick = function (v) { return Calc.formatTime(v, false); };
      }
      noteEl.textContent = metricNote + (summary && summary.summary.length ? " " + summary.summary[0] : "");
      var yTitle = perfMetric === "pace" ? "Allure (" + paceUnitLabel() + ")" : perfMetric === "speed" ? "Vitesse (km/h)" : "Temps (m:ss)";
      Charts.lineChart("chart-perf", {
        labels: list.map(function (p) { return formatDateShort(p.date); }),
        values: values,
        xTitle: "Date",
        yTitle: yTitle,
        tooltipTitles: list.map(function (p) {
          return formatDateFr(p.date) + " · " + (Calc.TYPE_LABELS[p.type] || p.type) + (p.demo ? " · Démo" : "");
        }),
        tooltipLines: lines,
        yTick: yTick,
      });
    }

    /* Tableau des records */
    var bests = bestByDistance(performances);
    $("perf-pr-body").innerHTML = DISTANCES.map(function (d) {
      var b = bests[d];
      return (
        '<tr class="' + (d === perfDistance ? "is-selected" : "") + '"><td><strong>' + distLabel(d) + "</strong></td>" +
        '<td class="num">' + (b ? "<strong>" + fmtTime(b.timeSec) + "</strong>" + (b.demo ? ' <span class="tag tag-demo">Démo</span>' : "") : "—") + "</td>" +
        "<td>" + (b ? formatDateFr(b.date) : "—") + "</td>" +
        '<td class="num">' + (b ? fmtPace(Calc.paceSecPerKm(d, b.timeSec)) + " " + paceUnitLabel() : "—") + "</td>" +
        '<td class="num">' + (b ? Calc.averageSpeedKmh(d, b.timeSec).toFixed(2) + " km/h" : "—") + "</td></tr>"
      );
    }).join("");

    initPeriodInputs();
    updatePeriodComparison();
  }

  /* ============================================================
     D. ANALYSE DE COURSE
     ============================================================ */

  function splitFieldsHTML(prefix, distance, step, values) {
    if (!step || step === "none") return "";
    var html = "";
    for (var d = step; d < distance; d += step) {
      var id = prefix + d;
      html +=
        '<div class="split-field"><label for="' + id + '">' + esc(distLabel(d)) + "</label>" +
        '<input id="' + id + '" class="split-input" type="text" inputmode="decimal" placeholder="mm:ss,cc" autocomplete="off" spellcheck="false" data-split-distance="' + d + '" value="' +
        esc(values && values[String(d)] ? values[String(d)] : "") + '"></div>';
    }
    return html;
  }

  function stepOptionsHTML(distance, includeNone) {
    var html = "";
    if (includeNone) html += '<option value="none">Aucun (optionnel)</option>';
    [400, 200, 100].forEach(function (step) {
      if (step < distance) html += '<option value="' + step + '">Tous les ' + step + " m</option>";
    });
    return html;
  }

  function detectStep(splits, distance) {
    if (!splits || !splits.length) return "none";
    var ds = splits.map(function (s) { return Number(s.distance); });
    var steps = [400, 200, 100];
    for (var i = 0; i < steps.length; i++) {
      var st = steps[i];
      if (st < distance && ds.every(function (d) { return d % st === 0; })) return String(st);
    }
    return "100";
  }

  function readSplitInputs(container) {
    var values = {};
    if (!container) return values;
    var inputs = container.querySelectorAll("[data-split-distance]");
    for (var i = 0; i < inputs.length; i++) {
      values[inputs[i].getAttribute("data-split-distance")] = inputs[i].value.trim();
    }
    return values;
  }

  function parseSplitValues(values) {
    var splits = [];
    var errors = [];
    Object.keys(values)
      .map(Number)
      .sort(function (a, b) { return a - b; })
      .forEach(function (d) {
        var raw = values[String(d)];
        if (!raw) return;
        var parsed = Calc.parseTime(raw);
        if (!parsed.ok) errors.push("Passage à " + d + " m : " + parsed.error);
        else splits.push({ distance: d, timeSec: parsed.seconds });
      });
    return { ok: errors.length === 0, splits: splits, errors: errors };
  }

  function openAnalysisEditor() {
    var perf = Store.getPerformance(analysisId);
    if (!perf) return;
    analysisSplitValues = {};
    (perf.splits || []).forEach(function (sp) {
      analysisSplitValues[String(sp.distance)] = Calc.formatTime(sp.timeSec, true);
    });
    analysisStep = perf.splits && perf.splits.length ? detectStep(perf.splits, perf.distance) : "200";
    if (analysisStep === "none") analysisStep = "200";
    analysisEditor = true;
    renderAnalyse();
  }

  function onAnalysisStepChange() {
    var perf = Store.getPerformance(analysisId);
    if (!perf) return;
    analysisSplitValues = readSplitInputs($("ana-split-fields"));
    analysisStep = this.value;
    $("ana-split-fields").innerHTML = splitFieldsHTML("ana-split-", perf.distance, Number(analysisStep), analysisSplitValues);
    $("ana-split-error").hidden = true;
  }

  function saveAnalysisSplits() {
    var perf = Store.getPerformance(analysisId);
    if (!perf) return;
    var errEl = $("ana-split-error");
    var values = readSplitInputs($("ana-split-fields"));
    var parsed = parseSplitValues(values);
    if (!parsed.ok) {
      errEl.hidden = false;
      errEl.textContent = parsed.errors.join(" ");
      return;
    }
    if (!parsed.splits.length && (!perf.splits || !perf.splits.length)) {
      errEl.hidden = false;
      errEl.textContent = "Renseigne au moins un temps intermédiaire.";
      return;
    }
    var check = Calc.validatePerformanceInput({
      distance: perf.distance,
      timeSec: perf.timeSec,
      date: perf.date,
      type: perf.type,
      splits: parsed.splits,
      comment: perf.comment,
    });
    if (!check.ok) {
      errEl.hidden = false;
      errEl.textContent = check.errors.join(" ");
      return;
    }
    Store.updatePerformance(perf.id, { splits: parsed.splits });
    refreshData();
    analysisEditor = false;
    toast(parsed.splits.length ? "Temps intermédiaires enregistrés." : "Temps intermédiaires supprimés.");
    renderAnalyse();
  }

  function analysisCompareHTML(perf, others, selectedId) {
    var other = null;
    others.forEach(function (p) {
      if (p.id === selectedId) other = p;
    });
    if (!other) {
      return '<div class="empty-inline">' + (others.length ? "Choisis une autre course (même distance) pour comparer les passages." : "Aucune autre performance sur " + esc(distLabel(perf.distance)) + " pour le moment.") + "</div>";
    }
    var cmp = Analysis.compareRaces(other, perf);
    var cls = cmp.equal ? "" : cmp.faster ? "accent-turq" : "accent-red";
    var html =
      '<div class="stat-strip-inset">' +
      statTile("Autre course", fmtTime(other.timeSec), formatDateFr(other.date) + (other.demo ? " · Démo" : ""), "") +
      statTile("Course analysée", fmtTime(perf.timeSec), formatDateFr(perf.date) + (perf.demo ? " · Démo" : ""), "") +
      statTile("Écart total (analysée − autre)", fmtSigned(cmp.timeDeltaSec) + " s", cmp.faster ? "course analysée plus rapide" : cmp.equal ? "identique" : "course analysée plus lente", cls) +
      statTile("Progression", fmtPct(cmp.progressionPct), "((autre − analysée) / autre) × 100", cls) +
      "</div>";
    if (cmp.segmentComparison) {
      html +=
        '<div class="table-wrap"><table><thead><tr><th>Portion</th><th class="num">Autre course</th><th class="num">Course analysée</th><th class="num">Écart</th></tr></thead><tbody>' +
        cmp.segmentComparison.map(function (s) {
          var c = s.diffSec < 0 ? "accent-turq" : s.diffSec > 0 ? "accent-red" : "";
          return "<tr><td>" + esc(s.label) + '</td><td class="num">' + s.aTimeSec.toFixed(2) + ' s</td><td class="num">' + s.bTimeSec.toFixed(2) + ' s</td><td class="num ' + c + '">' + fmtSigned(s.diffSec) + " s</td></tr>";
        }).join("") +
        "</tbody></table></div>";
    } else if (cmp.segmentNote) {
      html += '<div class="note-box">' + esc(cmp.segmentNote) + "</div>";
    }
    return html;
  }

  function renderAnalyse() {
    refreshData();
    Charts.destroy("chart-analysis");
    var perfs = allSortedDesc(performances);
    var wrap = $("ana-picker-wrap");
    var content = $("ana-content");
    var select = $("ana-perf");

    if (!perfs.length) {
      wrap.hidden = true;
      content.innerHTML = emptyStateHTML(
        "Aucune course à analyser",
        "Ajoute une performance avec tes temps intermédiaires pour découvrir la régularité de ta course et tes passages rapides ou lents.",
        ADD_BTN + DEMO_BTN
      );
      return;
    }

    wrap.hidden = false;
    select.innerHTML = perfs.map(function (p) {
      var hasSplits = p.splits && p.splits.length > 0;
      return '<option value="' + esc(p.id) + '">' + esc(formatDateFr(p.date) + " · " + distLabel(p.distance) + " · " + fmtTime(p.timeSec) + (hasSplits ? "" : " · sans passages") + (p.demo ? " · Démo" : "")) + "</option>";
    }).join("");

    var perf = null;
    perfs.forEach(function (p) { if (p.id === analysisId) perf = p; });
    if (!perf) {
      perfs.some(function (p) { if (p.splits && p.splits.length) { perf = p; return true; } return false; });
      if (!perf) perf = perfs[0];
      analysisId = perf.id;
      analysisEditor = false;
      analysisCompareId = "";
    }
    select.value = perf.id;

    var splits = perf.splits || [];
    var hasSplits = splits.length > 0;
    var pace = Calc.paceSecPerKm(perf.distance, perf.timeSec);
    var header =
      '<article class="card analysis-head"><div class="ana-perf-head"><div class="ana-perf-title">' +
      '<span class="tag tag-blue">' + distLabel(perf.distance) + "</span>" +
      '<span class="tag ' + typeTagClass(perf.type) + '">' + esc(Calc.TYPE_LABELS[perf.type] || perf.type) + "</span>" +
      (perf.demo ? '<span class="tag tag-demo">Démo</span>' : "") +
      '<span class="ana-perf-time">' + fmtTime(perf.timeSec) + "</span></div>" +
      '<div class="chip-row"><button type="button" class="btn btn-ghost btn-sm" data-action="edit-perf" data-id="' + esc(perf.id) + '">Modifier la performance</button>' +
      (hasSplits && !analysisEditor ? '<button type="button" class="btn btn-ghost btn-sm" data-action="ana-open-editor">Modifier les intermédiaires</button>' : "") +
      "</div></div>" +
      '<p class="perf-meta">' + formatDateFr(perf.date) + " · Allure " + fmtPace(pace) + " " + paceUnitLabel() + " · Vitesse " + Calc.averageSpeedKmh(perf.distance, perf.timeSec).toFixed(2) + " km/h</p>" +
      (perf.comment ? '<p class="perf-comment">' + esc(perf.comment) + "</p>" : "") +
      "</article>";

    var html = header;

    if (analysisEditor) {
      var defaultErr = "";
      html +=
        '<article class="card"><div class="card-head"><div><h2>Temps intermédiaires</h2>' +
        '<p class="card-sub">Saisis les temps cumulés aux points de passage. Laisse vide ceux que tu ne connais pas. Le temps final (' + fmtTime(perf.timeSec) + ") sert d'arrivée.</p></div></div>" +
        '<div class="split-editor"><div class="form-row"><div class="field"><label for="ana-step">Points de passage</label>' +
        '<select id="ana-step">' + stepOptionsHTML(perf.distance, false) + "</select></div></div>" +
        '<div class="split-grid" id="ana-split-fields">' + splitFieldsHTML("ana-split-", perf.distance, Number(analysisStep), analysisSplitValues) + "</div>" +
        '<p class="form-error" id="ana-split-error" role="alert"' + (defaultErr ? "" : " hidden") + ">" + esc(defaultErr) + "</p>" +
        '<div class="form-actions"><button type="button" class="btn btn-primary" data-action="ana-save-splits">Enregistrer les intermédiaires</button>' +
        '<button type="button" class="btn btn-ghost" data-action="ana-cancel-editor">Annuler</button></div></div></article>';
      content.innerHTML = html;
      $("ana-step").value = analysisStep;
      $("ana-step").addEventListener("change", onAnalysisStepChange);
      return;
    }

    if (!hasSplits) {
      html +=
        '<article class="card"><div class="card-head"><div><h2>Analyse indisponible</h2>' +
        '<p class="card-sub">Cette performance n\'a pas encore de temps intermédiaires.</p></div></div>' +
        '<div class="empty-inline">Ajoute des temps de passage (tous les 200 m, 400 m ou 100 m) pour analyser chaque portion, la régularité et les passages les plus rapides ou les plus lents.<div class="form-actions"><button type="button" class="btn btn-primary" data-action="ana-open-editor">Saisir les temps intermédiaires</button></div></div></article>';
      content.innerHTML = html;
      return;
    }

    var analysis = Analysis.analyzeRace(perf, { paceUnit: settings.paceUnit });
    if (!analysis) {
      html += '<article class="card"><div class="empty-inline">Les temps intermédiaires enregistrés ne sont pas exploitables. Modifie-les pour lancer l\'analyse.</div></article>';
      content.innerHTML = html;
      return;
    }

    var regClass = analysis.levelKey === "great" || analysis.levelKey === "good" ? "accent-turq" : analysis.levelKey === "medium" ? "accent-amber" : "accent-red";
    html +=
      '<div class="card stat-strip ana-summary">' +
      statTile("Plus rapide · " + analysis.fastest.fromM + "–" + analysis.fastest.toM + " m", analysis.fastest.timeSec.toFixed(2), "allure " + fmtPace(analysis.fastest.paceSecPerKm) + " " + paceUnitLabel(), "accent-turq", "s") +
      statTile("Plus lent · " + analysis.slowest.fromM + "–" + analysis.slowest.toM + " m", analysis.slowest.timeSec.toFixed(2), "allure " + fmtPace(analysis.slowest.paceSecPerKm) + " " + paceUnitLabel(), "accent-red", "s") +
      statTile("Régularité", analysis.level, "CV " + analysis.cvPct.toFixed(1) + " %", regClass) +
      statTile("Écart max − min", analysis.gapPct.toFixed(1), fmtSigned(analysis.gapSecPerKm, 1) + " s/km", "accent-amber", "%") +
      "</div>";

    /* Graphique en barres : allure par portion */
    html +=
      '<article class="card"><div class="card-head"><div><p class="card-kicker">Découpage</p><h2>Allure par portion</h2>' +
      '<p class="card-sub">Plus bas = plus rapide. En turquoise : portion la plus rapide. En rouge : la plus lente.</p></div></div>' +
      '<div class="chart-box chart-box-sm"><canvas id="chart-analysis" role="img" aria-label="Allure par portion"></canvas></div></article>';

    /* Tableau détaillé des portions */
    var cumCs = 0;
    var rows = analysis.segments.map(function (seg) {
      cumCs += Calc.toCs(seg.timeSec);
      var gap = ((seg.paceSecPerKm - analysis.avgPaceSecPerKm) / analysis.avgPaceSecPerKm) * 100;
      var gapClass = Math.abs(gap) < 0.05 ? "" : gap < 0 ? "accent-turq" : "accent-red";
      var tag = "";
      if (seg === analysis.fastest) tag += ' <span class="tag tag-turq">Rapide</span>';
      if (seg === analysis.slowest && analysis.slowest !== analysis.fastest) tag += ' <span class="tag tag-red">Lent</span>';
      return (
        "<tr><td><strong>" + seg.fromM + "–" + seg.toM + " m</strong>" + tag + "</td>" +
        '<td class="num">' + seg.timeSec.toFixed(2) + " s</td>" +
        '<td class="num">' + Calc.formatTime(Calc.fromCs(cumCs)) + "</td>" +
        '<td class="num">' + fmtPace(seg.paceSecPerKm) + " " + paceUnitLabel() + "</td>" +
        '<td class="num">' + seg.speedKmh.toFixed(2) + " km/h</td>" +
        '<td class="num ' + gapClass + '">' + fmtPct(gap) + "</td></tr>"
      );
    }).join("");

    html +=
      '<article class="card"><div class="card-head"><div><p class="card-kicker">Détail</p><h2>Comparaison des passages</h2>' +
      '<p class="card-sub">Écart de chaque portion par rapport à l\'allure moyenne de la course.</p></div></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Portion</th><th class="num">Temps</th><th class="num">Cumulé</th><th class="num">Allure</th><th class="num">Vitesse</th><th class="num">Écart moyenne</th></tr></thead><tbody>' +
      rows + "</tbody></table></div></article>";

    /* Résumé automatique */
    html +=
      '<article class="card"><div class="card-head"><div><p class="card-kicker">Lecture</p><h2>Résumé automatique</h2>' +
      '<p class="card-sub">Explications générées par des règles mathématiques.</p></div></div>' +
      '<ul class="summary-list">' + analysis.summary.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>" +
      '<div class="note-box">Analyse automatique fondée sur des règles mathématiques (allure, écarts, écart type). PaceLab n\'utilise pas d\'IA dans cette version : aucun modèle de langage n\'est appelé.</div></article>';

    /* Comparaison avec une autre course de même distance */
    var others = perfs.filter(function (p) { return p.id !== perf.id && Number(p.distance) === Number(perf.distance); });
    var stillThere = others.some(function (p) { return p.id === analysisCompareId; });
    if (!stillThere) analysisCompareId = "";
    var compareOptions = '<option value="">Aucune</option>' + others.map(function (p) {
      var n = p.splits ? p.splits.length : 0;
      return '<option value="' + esc(p.id) + '"' + (p.id === analysisCompareId ? " selected" : "") + ">" +
        esc(formatDateFr(p.date) + " · " + fmtTime(p.timeSec) + (n ? " · " + n + " passage(s)" : " · sans passages") + (p.demo ? " · Démo" : "")) + "</option>";
    }).join("");

    html +=
      '<article class="card"><div class="card-head"><div><p class="card-kicker">Comparaison</p><h2>Comparer à une autre course</h2>' +
      '<p class="card-sub">Même distance. Écart = course analysée − autre course (négatif = portion plus rapide).</p></div>' +
      '<div class="field field-inline"><label for="ana-compare">Autre course</label><select id="ana-compare">' + compareOptions + "</select></div></div>" +
      '<div id="ana-compare-result">' + analysisCompareHTML(perf, others, analysisCompareId) + "</div></article>";

    content.innerHTML = html;

    /* Graphique en barres */
    var segs = analysis.segments;
    var barValues = segs.map(function (seg) {
      return Number(Calc.paceForUnit(seg.paceSecPerKm, settings.paceUnit).toFixed(2));
    });
    var barColors = segs.map(function (seg) {
      if (seg === analysis.fastest) return "rgba(53, 214, 188, 0.9)";
      if (seg === analysis.slowest) return "rgba(255, 111, 111, 0.86)";
      return "rgba(67, 138, 255, 0.78)";
    });
    var barHover = segs.map(function (seg) {
      if (seg === analysis.fastest) return "#35D6BC";
      if (seg === analysis.slowest) return "#FF6F6F";
      return "#438AFF";
    });
    Charts.barChart("chart-analysis", {
      labels: segs.map(function (seg) { return seg.fromM + "–" + seg.toM; }),
      values: barValues,
      colors: barColors,
      hoverColors: barHover,
      xTitle: "Portion (m)",
      yTitle: "Allure (" + paceUnitLabel() + ")",
      tooltipTitles: segs.map(function (seg) { return "Portion " + seg.fromM + "–" + seg.toM + " m"; }),
      tooltipLines: segs.map(function (seg) {
        return "Allure : " + fmtPace(seg.paceSecPerKm) + " " + paceUnitLabel() + " · Temps : " + seg.timeSec.toFixed(2) + " s";
      }),
      yTick: function (v) { return Calc.formatPace(v); },
    });

    $("ana-compare").addEventListener("change", function () {
      analysisCompareId = this.value;
      renderAnalyse();
    });
  }

  /* ============================================================
     E. HISTORIQUE
     ============================================================ */

  function perfItemHTML(p, bests) {
    var n = p.splits ? p.splits.length : 0;
    var best = bests ? bests[p.distance] : null;
    var isRecord = !p.demo && best && best.id === p.id;
    return (
      '<li class="perf-item">' +
      '<div class="perf-time-col"><span class="perf-time">' + fmtTime(p.timeSec) + '</span><span class="perf-pace">' + fmtPace(Calc.paceSecPerKm(p.distance, p.timeSec)) + " " + paceUnitLabel() + "</span></div>" +
      '<div class="perf-info"><div class="perf-tags"><span class="tag tag-blue">' + distLabel(p.distance) + "</span>" +
      '<span class="tag ' + typeTagClass(p.type) + '">' + esc(Calc.TYPE_LABELS[p.type] || p.type) + "</span>" +
      (isRecord ? '<span class="tag tag-turq">Record perso</span>' : "") +
      (p.demo ? '<span class="tag tag-demo">Démo</span>' : "") + "</div>" +
      '<div class="perf-meta">' + formatDateFr(p.date) + " · " + (n ? n + " passage" + (n > 1 ? "s" : "") : "Sans passages") + "</div>" +
      (p.comment ? '<p class="perf-comment">' + esc(p.comment) + "</p>" : "") + "</div>" +
      '<div class="perf-actions">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-action="analyse-perf" data-id="' + esc(p.id) + '">Analyser</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-action="edit-perf" data-id="' + esc(p.id) + '">Modifier</button>' +
      '<button class="btn btn-danger btn-sm" type="button" data-action="delete-perf" data-id="' + esc(p.id) + '">Supprimer</button>' +
      "</div></li>"
    );
  }

  function renderHistorique() {
    refreshData();
    var distSel = $("hist-distance");
    var from = $("hist-from").value;
    var to = $("hist-to").value;
    var all = allSortedDesc(performances);
    var list = all.filter(function (p) {
      if (distSel.value !== "all" && Number(p.distance) !== Number(distSel.value)) return false;
      if (from && p.date < from) return false;
      if (to && p.date > to) return false;
      return true;
    });
    var content = $("hist-content");
    var countEl = $("hist-count");
    var filtered = distSel.value !== "all" || from || to;

    if (!all.length) {
      countEl.textContent = "";
      content.innerHTML = emptyStateHTML(
        "Ton historique est vide pour l'instant",
        "Ajoute ta première performance pour commencer, ou explore l'application avec les données de démonstration (badge Démo).",
        ADD_BTN + DEMO_BTN
      );
      return;
    }

    countEl.textContent = list.length + (list.length > 1 ? " performances affichées" : " performance affichée") + " sur " + all.length + (filtered ? " (filtres actifs)" : "");

    if (!list.length) {
      content.innerHTML =
        '<article class="card empty-state"><div class="empty-icon" aria-hidden="true">' + ICONS.pulse + "</div>" +
        "<h2>Aucune performance ne correspond à ces filtres</h2>" +
        "<p>Élargis la période ou choisis une autre distance.</p>" +
        '<div class="empty-actions"><button class="btn btn-primary" type="button" data-action="reset-history-filters">Réinitialiser les filtres</button></div></article>';
      return;
    }

    var bests = bestByDistance(all);
    content.innerHTML = '<ul class="perf-list">' + list.map(function (p) { return perfItemHTML(p, bests); }).join("") + "</ul>";
  }

  async function deletePerf(id) {
    var perf = Store.getPerformance(id);
    if (!perf) return;
    var ok = await askConfirm({
      title: "Supprimer cette performance ?",
      message: "La performance du " + formatDateFr(perf.date) + " sur " + distLabel(perf.distance) + " (" + fmtTime(perf.timeSec) + ") sera supprimée définitivement.",
      confirmLabel: "Supprimer",
    });
    if (!ok) return;
    Store.deletePerformance(id);
    if (analysisId === id) analysisId = null;
    refreshData();
    toast("Performance supprimée.");
    renderActive();
  }

  /* ============================================================
     F. PARAMÈTRES
     ============================================================ */

  function renderDataStatus() {
    refreshData();
    var total = performances.length;
    var demo = performances.filter(function (p) { return p.demo; }).length;
    $("data-status").innerHTML = total
      ? "<strong>" + total + "</strong> performance" + (total > 1 ? "s" : "") + " enregistrée" + (total > 1 ? "s" : "") + " · dont <strong>" + demo + "</strong> de démonstration."
      : "Aucune performance enregistrée pour le moment.";
    $("btnDeleteDemo").disabled = demo === 0;
    $("btnDeleteAll").disabled = total === 0;
    $("btnLoadDemo").textContent = demo ? "Recharger les données de démo" : "Charger les données de démo";
  }

  function renderParametres() {
    refreshData();
    $("set-pseudo").value = settings.pseudo;
    $("profile-name").textContent = settings.pseudo;
    $("profile-avatar").textContent = initials(settings.pseudo);
    $("set-pace-unit").value = settings.paceUnit;
    $("set-default-distance").value = String(settings.defaultDistance);
    $("set-hundredths").checked = !!settings.showHundredths;
    $("import-report").innerHTML = "";
    renderDataStatus();
  }

  function savePseudo(event) {
    if (event) event.preventDefault();
    var value = $("set-pseudo").value.trim();
    if (!value) {
      toast("Ajoute un pseudo pour personnaliser ton espace.", "error");
      $("set-pseudo").focus();
      return;
    }
    Store.saveSettings({ pseudo: value.slice(0, 24) });
    refreshData();
    $("set-pseudo").value = settings.pseudo;
    $("profile-name").textContent = settings.pseudo;
    $("profile-avatar").textContent = initials(settings.pseudo);
    toast("C'est enregistré, " + settings.pseudo + " !");
  }

  async function loadDemoDataWithConfirm() {
    refreshData();
    var demo = performances.filter(function (p) { return p.demo; }).length;
    if (demo > 0) {
      var ok = await askConfirm({
        title: "Recharger les données de démo ?",
        message: "Les " + demo + " performances de démonstration actuelles seront remplacées par de nouvelles données de démo. Tes performances réelles ne sont pas modifiées.",
        confirmLabel: "Recharger",
        danger: false,
      });
      if (!ok) return;
    }
    var n = Store.loadDemoData();
    refreshData();
    $("import-report").innerHTML = "";
    if (activeRoute === "parametres") renderDataStatus();
    toast(n + " données de démo chargées. Elles portent le badge Démo.");
    if (activeRoute !== "parametres") renderActive();
  }

  async function deleteDemoDataWithConfirm() {
    refreshData();
    var demo = performances.filter(function (p) { return p.demo; }).length;
    if (!demo) return;
    var ok = await askConfirm({
      title: "Supprimer les données de démo ?",
      message: "Les " + demo + " performances de démonstration seront supprimées. Tes performances réelles sont conservées.",
      confirmLabel: "Supprimer la démo",
    });
    if (!ok) return;
    Store.deleteDemoData();
    refreshData();
    renderDataStatus();
    toast("Données de démonstration supprimées. Tes performances réelles sont conservées.");
  }

  async function deleteAllWithConfirm() {
    refreshData();
    if (!performances.length) return;
    var ok = await askConfirm({
      title: "Supprimer toutes les performances ?",
      message: "Les " + performances.length + " performances enregistrées (réelles et démo) seront supprimées définitivement. Pense à exporter une sauvegarde JSON avant. Tes préférences sont conservées.",
      confirmLabel: "Tout supprimer",
    });
    if (!ok) return;
    Store.deleteAllPerformances();
    analysisId = null;
    analysisCompareId = "";
    refreshData();
    renderDataStatus();
    toast("Toutes les performances ont été supprimées.");
  }

  function handleImportFile(event) {
    var input = event.target;
    var file = input.files && input.files[0];
    if (!file) return;
    var report = $("import-report");
    report.innerHTML = "";
    if (file.size > 2 * 1024 * 1024) {
      toast("Ce fichier est trop lourd : 2 Mo maximum.", "error");
      input.value = "";
      return;
    }
    file.text().then(function (text) {
      input.value = "";
      var result = Store.importJSON(text);
      refreshData();
      renderDataStatus();
      if (!result.ok) {
        toast(result.error, "error");
        report.innerHTML = '<div class="import-report"><strong>Import impossible :</strong> ' + esc(result.error) + "</div>";
        return;
      }
      toast("Import : " + result.imported + " ajoutée(s)" + (result.skipped ? ", " + result.skipped + " ignorée(s)" : "") + ".");
      var details = "";
      if (result.messages && result.messages.length) {
        details = "<ul>" + result.messages.slice(0, 12).map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul>";
        if (result.messages.length > 12) details += '<p class="field-hint">… et ' + (result.messages.length - 12) + " autre(s) message(s).</p>";
      }
      var goalsNote = result.goalsImported ? " et " + result.goalsImported + " objectif" + (result.goalsImported > 1 ? "s" : "") : "";
      var reportHtml = '<div class="import-report"><strong>Import terminé :</strong> ' + result.imported + " performance(s) ajoutée(s), " + result.skipped + " ignorée(s)" + goalsNote + "." + details + "</div>";
      if (result.imported > 0) {
        analysisEditor = false;
        analysisCompareId = "";
        renderActive(); // recharge la page Paramètres (et efface le rapport)
      }
      $("import-report").innerHTML = reportHtml;
    }).catch(function () {
      input.value = "";
      toast("Impossible de lire le fichier. Réessaie avec un autre fichier.", "error");
    });
  }

  /* ============================================================
     DIALOGUE : AJOUTER / MODIFIER UNE PERFORMANCE
     ============================================================ */

  function rebuildPfStepOptions(distance, selected) {
    var sel = $("pf-splits-step");
    sel.innerHTML = stepOptionsHTML(distance, true);
    var wanted = selected || "none";
    var exists = Array.prototype.some.call(sel.options, function (o) { return o.value === wanted; });
    sel.value = exists ? wanted : "none";
    pfStep = sel.value;
  }

  function renderPfSplitFields() {
    var distance = Number($("pf-distance").value);
    var container = $("pf-splits-fields");
    container.innerHTML = pfStep === "none" ? "" : splitFieldsHTML("pf-split-", distance, Number(pfStep), pfSplitValues);
    $("pf-splits-hint").textContent = pfStep === "none"
      ? "Optionnel : choisis un pas de passage pour saisir tes temps intermédiaires."
      : "Laisse vide les passages que tu ne connais pas. Le temps final sert d'arrivée.";
  }

  function openPerfDialog(opts) {
    opts = opts || {};
    var perf = opts.perf || null;
    var prefill = opts.prefill || null;
    pfEditingId = perf ? perf.id : null;
    pfSplitValues = {};

    var distance;
    var timeStr;
    var date;
    var type;
    var comment;
    if (perf) {
      distance = Number(perf.distance);
      timeStr = Calc.formatTime(perf.timeSec, true);
      date = perf.date;
      type = perf.type;
      comment = perf.comment || "";
      pfStep = detectStep(perf.splits || [], distance);
      (perf.splits || []).forEach(function (sp) {
        pfSplitValues[String(sp.distance)] = Calc.formatTime(sp.timeSec, true);
      });
    } else {
      distance = prefill && prefill.distance ? Number(prefill.distance) : settings.defaultDistance;
      timeStr = prefill && prefill.timeSec ? Calc.formatTime(prefill.timeSec, true) : "";
      date = todayISO();
      type = "course";
      comment = "";
      pfStep = "none";
    }

    $("pf-title").textContent = perf ? "Modifier la performance" : "Ajouter une performance";
    $("pf-submit").textContent = perf ? "Enregistrer les modifications" : "Ajouter la performance";
    $("pf-distance").value = String(distance);
    $("pf-time").value = timeStr;
    $("pf-date").value = date;
    $("pf-date").max = todayISO();
    $("pf-type").value = type;
    $("pf-comment").value = comment;
    $("pf-error").hidden = true;
    $("pf-error").textContent = "";
    $("pf-time-hint").className = "field-hint";
    $("pf-time-hint").textContent = "Exemple : 2:04 pour 2 min 04 s.";

    rebuildPfStepOptions(distance, pfStep);
    renderPfSplitFields();
    $("perfDialog").showModal();
    $("pf-time").focus();
  }

  function onPfDistanceChange() {
    var distance = Number($("pf-distance").value);
    pfSplitValues = {};
    pfStep = "none";
    rebuildPfStepOptions(distance, "none");
    renderPfSplitFields();
  }

  function onPfStepChange() {
    pfSplitValues = readSplitInputs($("pf-splits-fields"));
    pfStep = this.value;
    renderPfSplitFields();
  }

  function submitPerfForm(event) {
    if (event) event.preventDefault();
    var errEl = $("pf-error");
    var distance = Number($("pf-distance").value);
    var errors = [];
    var parsedTime = Calc.parseTime($("pf-time").value);
    if (!parsedTime.ok) errors.push(parsedTime.error);
    var parsedSplits = parseSplitValues(readSplitInputs($("pf-splits-fields")));
    if (!parsedSplits.ok) errors = errors.concat(parsedSplits.errors);
    var date = $("pf-date").value;
    var type = $("pf-type").value;
    var comment = $("pf-comment").value.trim();

    if (parsedTime.ok) {
      var check = Calc.validatePerformanceInput({
        distance: distance,
        timeSec: parsedTime.seconds,
        date: date,
        type: type,
        splits: parsedSplits.splits,
        comment: comment,
      });
      if (!check.ok) errors = errors.concat(check.errors);
    } else if (!date) {
      errors.push("La date est obligatoire.");
    }

    if (errors.length) {
      errEl.hidden = false;
      errEl.innerHTML = "<strong>Presque !</strong> " + esc(errors.join(" "));
      return;
    }

    var payload = {
      distance: distance,
      timeSec: parsedTime.seconds,
      date: date,
      type: type,
      comment: comment,
      splits: parsedSplits.splits,
    };

    if (pfEditingId) {
      var existing = Store.getPerformance(pfEditingId);
      payload.demo = existing ? !!existing.demo : false;
      Store.updatePerformance(pfEditingId, payload);
      toast("Performance mise à jour.");
    } else {
      var created = Store.addPerformance(payload);
      analysisId = created.id;
      analysisCompareId = "";
      analysisEditor = false;
      toast("Performance ajoutée à ton historique.");
    }

    perfDistance = distance;
    dashDistance = distance;
    $("perfDialog").close();
    refreshData();
    renderActive();
  }

  /* ============================================================
     INITIALISATION ET ÉVÉNEMENTS
     ============================================================ */

  function fillDistanceSelect(el, includeAll) {
    if (!el) return;
    var html = includeAll ? '<option value="all">Toutes les distances</option>' : "";
    html += DISTANCES.map(function (d) {
      return '<option value="' + d + '">' + esc(distLabel(d)) + "</option>";
    }).join("");
    el.innerHTML = html;
  }

  function initStaticControls() {
    fillDistanceSelect($("calc-distance"), false);
    fillDistanceSelect($("obj-distance"), false);
    fillDistanceSelect($("pf-distance"), false);
    fillDistanceSelect($("set-default-distance"), false);
    fillDistanceSelect($("hist-distance"), true);
    fillDistanceSelect($("goal-distance"), false);

    $("calc-distance").value = String(settings.defaultDistance);
    $("obj-distance").value = String(settings.defaultDistance);
    $("set-default-distance").value = String(settings.defaultDistance);

    $("calc-distance").addEventListener("change", updateCalc);
    $("calc-time").addEventListener("input", updateCalc);
    $("obj-distance").addEventListener("change", updateObjective);
    $("obj-time").addEventListener("input", updateObjective);
    $("cmp-a").addEventListener("change", updateCompare);
    $("cmp-b").addEventListener("change", updateCompare);

    $("perf-metric").addEventListener("change", function () {
      perfMetric = this.value;
      renderPerformance();
    });

    ["per-a-from", "per-a-to", "per-b-from", "per-b-to"].forEach(function (id) {
      $(id).addEventListener("change", updatePeriodComparison);
    });

    $("ana-perf").addEventListener("change", function () {
      analysisId = this.value;
      analysisEditor = false;
      analysisCompareId = "";
      renderAnalyse();
    });

    ["hist-distance", "hist-from", "hist-to"].forEach(function (id) {
      $(id).addEventListener("change", renderHistorique);
    });

    /* Dialogue performance */
    $("perfForm").addEventListener("submit", submitPerfForm);
    $("pf-close").addEventListener("click", function () { $("perfDialog").close(); });
    $("pf-cancel").addEventListener("click", function () { $("perfDialog").close(); });
    $("pf-distance").addEventListener("change", onPfDistanceChange);
    $("pf-splits-step").addEventListener("change", onPfStepChange);
    $("pf-time").addEventListener("input", function () {
      readTimeWithHint("pf-time", "pf-time-hint", "Exemple : 2:04 pour 2 min 04 s.");
    });

    /* Dialogue confirmation */
    $("confirm-ok").addEventListener("click", function () { settleConfirm(true); });
    $("confirm-cancel").addEventListener("click", function () { settleConfirm(false); });
    $("confirmDialog").addEventListener("cancel", function (event) {
      event.preventDefault();
      settleConfirm(false);
    });

    /* Paramètres */
    $("pseudo-form").addEventListener("submit", savePseudo);
    $("set-pace-unit").addEventListener("change", function () {
      Store.saveSettings({ paceUnit: this.value });
      refreshData();
      toast("Préférences enregistrées.");
    });
    $("set-hundredths").addEventListener("change", function () {
      Store.saveSettings({ showHundredths: this.checked });
      refreshData();
      toast("Préférences enregistrées.");
    });
    $("set-default-distance").addEventListener("change", function () {
      Store.saveSettings({ defaultDistance: Number(this.value) });
      refreshData();
      toast("Préférences enregistrées.");
    });
    $("btnLoadDemo").addEventListener("click", loadDemoDataWithConfirm);
    $("btnDeleteDemo").addEventListener("click", deleteDemoDataWithConfirm);
    $("btnDeleteAll").addEventListener("click", deleteAllWithConfirm);
    $("importFile").addEventListener("change", handleImportFile);

    /* Objectif sportif */
    $("goalForm").addEventListener("submit", submitGoalForm);
    $("goal-close").addEventListener("click", function () { $("goalDialog").close(); });
    $("goal-cancel").addEventListener("click", function () { $("goalDialog").close(); });
    $("goal-delete").addEventListener("click", deleteCurrentGoal);
    $("goal-distance").addEventListener("change", function () { syncGoalDialogFields(Number(this.value)); });
    $("goal-time").addEventListener("input", function () {
      readTimeWithHint("goal-time", "goal-hint", "Exemples : 2:00 · 4:15,50");
    });

    /* Aperçu du profil pendant la saisie du pseudo */
    $("set-pseudo").addEventListener("input", function () {
      var v = this.value.trim();
      $("profile-name").textContent = v || "Athlète";
      $("profile-avatar").textContent = initials(v || "Athlète");
    });
  }

  function initSidebar() {
    $("menuBtn").addEventListener("click", openSidebar);
    $("sidebarClose").addEventListener("click", closeSidebar);
    $("sidebarOverlay").addEventListener("click", closeSidebar);
    var links = document.querySelectorAll(".nav-link");
    for (var i = 0; i < links.length; i++) {
      links[i].addEventListener("click", closeSidebar);
    }
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeSidebar();
    });
  }

  function initDelegatedClicks() {
    document.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || typeof target.closest !== "function") return;
      var el = target.closest("[data-action]");
      if (!el) return;
      var action = el.getAttribute("data-action");
      var id = el.getAttribute("data-id");

      if (action === "add-perf") {
        openPerfDialog({});
      } else if (action === "dash-distance") {
        dashDistance = Number(el.getAttribute("data-distance"));
        renderDashboard();
      } else if (action === "add-perf-for") {
        openPerfDialog({ prefill: { distance: Number(el.getAttribute("data-distance")) } });
      } else if (action === "open-goal") {
        openGoalDialog({});
      } else if (action === "calc-goal") {
        var goalTimeRaw = $("obj-time").value;
        var goalTimeParsed = Calc.parseTime(goalTimeRaw);
        if (!goalTimeRaw.trim()) {
          toast("Saisis d'abord un objectif de temps pour le définir.", "error");
          $("obj-time").focus();
        } else if (!goalTimeParsed.ok) {
          toast("Vérifie ton objectif de temps avant de l'enregistrer.", "error");
          $("obj-time").focus();
        } else {
          openGoalDialog({ distance: Number($("obj-distance").value), targetText: Calc.formatTime(goalTimeParsed.seconds, true) });
        }
      } else if (action === "go") {
        navigate(el.getAttribute("data-route"));
      } else if (action === "load-demo") {
        loadDemoDataWithConfirm();
      } else if (action === "perf-distance") {
        perfDistance = Number(el.getAttribute("data-distance"));
        renderPerformance();
      } else if (action === "edit-perf") {
        var perf = Store.getPerformance(id);
        if (perf) {
          if ($("perfDialog").open) $("perfDialog").close();
          openPerfDialog({ perf: perf });
        }
      } else if (action === "delete-perf") {
        deletePerf(id);
      } else if (action === "analyse-perf") {
        if (id) {
          analysisId = id;
          analysisEditor = false;
          analysisCompareId = "";
        }
        navigate("analyse");
      } else if (action === "reset-history-filters") {
        $("hist-distance").value = "all";
        $("hist-from").value = "";
        $("hist-to").value = "";
        renderHistorique();
      } else if (action === "export-json") {
        exportJSONFile();
      } else if (action === "export-csv") {
        exportCSVFile();
      } else if (action === "import-json") {
        $("importFile").click();
      } else if (action === "calc-save") {
        saveCalcAsPerf();
      } else if (action === "ana-open-editor") {
        openAnalysisEditor();
      } else if (action === "ana-cancel-editor") {
        analysisEditor = false;
        renderAnalyse();
      } else if (action === "ana-save-splits") {
        saveAnalysisSplits();
      }
    });
  }

  let deferredInstallPrompt = null;
  var paceLabIsInstalled =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;
  window.addEventListener("appinstalled", function () {
  paceLabIsInstalled = true;
  deferredInstallPrompt = null;

  var banner = document.querySelector(".install-app-banner");
  if (banner) banner.remove();
});
window.addEventListener("beforeinstallprompt", function (event) {
  event.preventDefault();
  deferredInstallPrompt = event;
});

document.addEventListener("click", async function (event) {
  var button = event.target.closest && event.target.closest("#installPaceLabBtn");
if (!button) return;

  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  } else {
    alert("Pour installer PaceLab : ouvre le menu ⋮ de Chrome, puis choisis « Installer l'application » ou « Ajouter à l'écran d'accueil ».");
  }
});
  function init() {
    if (window.Chart) Charts.setupDefaults();
    initStaticControls();
    initSidebar();
    initDelegatedClicks();
    window.addEventListener("hashchange", onRoute);
    if (!location.hash) history.replaceState(null, "", "#/dashboard");
    onRoute();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
