/*
 * PaceLab — Graphiques (charts.js)
 * ------------------------------------------------------------
 * Habillage minimaliste des graphiques Chart.js :
 *  - courbe de progression (trait fin, points discrets, dégradé léger)
 *  - barres d'allure par portion
 *  - axes avec titres et unités lisibles
 *  - infos au survol, animations discrètes
 */
(function (global) {
  "use strict";

  var COLORS = {
    blue: "#438AFF",
    teal: "#35D6BC",
    red: "#FF6F6F",
    amber: "#F2B55C",
    text: "#F4F6FA",
    muted: "#929FB2",
    grid: "rgba(146, 159, 178, 0.09)",
    card: "#0F1729",
  };

  var FONT_BODY = '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  var FONT_NUM = '"Space Grotesk", "Inter", ui-monospace, Consolas, monospace';
  var FONT_DISPLAY = '"Manrope", "Inter", system-ui, sans-serif';

  var instances = {};

  function destroy(id) {
    if (instances[id]) {
      try {
        instances[id].destroy();
      } catch (e) {
        /* instance déjà détruite */
      }
      delete instances[id];
    }
  }

  function animationsEnabled() {
    if (global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    return true;
  }

  function setupDefaults() {
    if (!global.Chart) return;
    var Chart = global.Chart;
    Chart.defaults.color = COLORS.muted;
    Chart.defaults.font.family = FONT_BODY;
    Chart.defaults.font.size = 11;
    Chart.defaults.borderColor = COLORS.grid;

    var tooltip = Chart.defaults.plugins.tooltip;
    tooltip.backgroundColor = "rgba(11, 16, 32, 0.96)";
    tooltip.borderColor = "rgba(146, 159, 178, 0.24)";
    tooltip.borderWidth = 1;
    tooltip.titleColor = COLORS.text;
    tooltip.titleFont = { family: FONT_DISPLAY, size: 12, weight: 700 };
    tooltip.titleMarginBottom = 5;
    tooltip.bodyColor = "#C9D4E5";
    tooltip.bodyFont = { family: FONT_NUM, size: 12, weight: 500 };
    tooltip.padding = 12;
    tooltip.cornerRadius = 10;
    tooltip.caretSize = 5;
    tooltip.displayColors = false;
    Chart.defaults.plugins.legend.display = false;
  }

  function axisTitle(text) {
    return {
      display: !!text,
      text: text || "",
      color: COLORS.muted,
      font: { family: FONT_BODY, size: 11, weight: 500 },
      padding: 8,
    };
  }

  function scaleOptions(options) {
    return {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: COLORS.muted,
          font: { family: FONT_NUM, size: 11 },
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 6,
          padding: 6,
        },
        title: axisTitle(options.xTitle || ""),
      },
      y: {
        beginAtZero: false,
        grid: { color: COLORS.grid, drawTicks: false },
        border: { display: false },
        ticks: {
          color: COLORS.muted,
          font: { family: FONT_NUM, size: 11 },
          maxTicksLimit: 5,
          padding: 10,
          callback: function (value) {
            return options.yTick ? options.yTick(value) : value;
          },
        },
        title: axisTitle(options.yTitle || ""),
      },
    };
  }

  function tooltipCallbacks(options) {
    return {
      title: function (items) {
        if (!items.length) return "";
        return options.tooltipTitles ? options.tooltipTitles[items[0].dataIndex] : items[0].label;
      },
      label: function (item) {
        return options.tooltipLines ? options.tooltipLines[item.dataIndex] : String(item.formattedValue);
      },
    };
  }

  /* Courbe de progression. */
  function lineChart(id, options) {
    if (!global.Chart) return;
    var canvas = document.getElementById(id);
    if (!canvas) return;
    destroy(id);
    var ctx = canvas.getContext("2d");
    var gradient = ctx.createLinearGradient(0, 0, 0, 320);
    gradient.addColorStop(0, "rgba(67, 138, 255, 0.20)");
    gradient.addColorStop(0.55, "rgba(67, 138, 255, 0.05)");
    gradient.addColorStop(1, "rgba(67, 138, 255, 0)");

    instances[id] = new global.Chart(ctx, {
      type: "line",
      data: {
        labels: options.labels,
        datasets: [
          {
            data: options.values,
            borderColor: COLORS.blue,
            backgroundColor: gradient,
            borderWidth: 2,
            fill: true,
            tension: 0.35,
            cubicInterpolationMode: "monotone",
            pointRadius: 3.5,
            pointHoverRadius: 6.5,
            pointBackgroundColor: COLORS.card,
            pointBorderColor: COLORS.blue,
            pointBorderWidth: 2,
            pointHoverBackgroundColor: COLORS.teal,
            pointHoverBorderColor: COLORS.teal,
            pointHitRadius: 18,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: animationsEnabled() ? { duration: 650, easing: "easeOutQuart" } : false,
        interaction: { mode: "index", intersect: false },
        layout: { padding: { top: 4, right: 2 } },
        scales: scaleOptions(options),
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: tooltipCallbacks(options) },
        },
      },
    });
  }

  /* Barres (allure par portion). colors peut être une couleur ou un tableau. */
  function barChart(id, options) {
    if (!global.Chart) return;
    var canvas = document.getElementById(id);
    if (!canvas) return;
    destroy(id);
    var ctx = canvas.getContext("2d");
    instances[id] = new global.Chart(ctx, {
      type: "bar",
      data: {
        labels: options.labels,
        datasets: [
          {
            data: options.values,
            backgroundColor: options.colors || "rgba(67, 138, 255, 0.8)",
            hoverBackgroundColor: options.hoverColors || options.colors || COLORS.blue,
            borderRadius: 6,
            borderSkipped: "bottom",
            barPercentage: 0.58,
            categoryPercentage: 0.8,
            maxBarThickness: 56,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: animationsEnabled() ? { duration: 520, easing: "easeOutQuart" } : false,
        interaction: { mode: "index", intersect: false },
        layout: { padding: { top: 4, right: 2 } },
        scales: scaleOptions(options),
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: tooltipCallbacks(options) },
        },
      },
    });
  }

  global.PaceLabCharts = {
    COLORS: COLORS,
    setupDefaults: setupDefaults,
    destroy: destroy,
    lineChart: lineChart,
    barChart: barChart,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
