import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend } from "chart.js";
import type { ChartOptions } from "chart.js";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

export const distanceFormatter = new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 2 });

export const distanceChartOptions: ChartOptions<"line"> = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: "index", intersect: false },
  elements: { line: { tension: 0.25, borderWidth: 2 }, point: { radius: 2, hoverRadius: 6 } },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: "#14243a",
      titleColor: "#f4fbff",
      bodyColor: "#c8d7e4",
      padding: 12,
      callbacks: {
        label: (context) => context.parsed.y === null ? "" : "Avstånd: " + distanceFormatter.format(context.parsed.y) + " cm",
      },
    },
  },
  scales: {
    x: {
      title: { display: true, text: "Datum och tid", color: "#9db2c5" },
      ticks: { color: "#9db2c5", autoSkip: true, maxTicksLimit: 6, maxRotation: 0 },
      grid: { color: "rgba(145, 171, 191, 0.08)" },
      border: { color: "rgba(145, 171, 191, 0.18)" },
    },
    y: {
      title: { display: true, text: "Avstånd (cm)", color: "#9db2c5" },
      ticks: { color: "#9db2c5", callback: (value) => value + " cm" },
      grid: { color: "rgba(145, 171, 191, 0.12)" },
      border: { display: false },
    },
  },
};

export const legacyChartOptions: ChartOptions<"line"> = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: "index", intersect: false },
  plugins: {
    legend: { labels: { color: "#c8d7e4" } },
    tooltip: { backgroundColor: "#14243a", titleColor: "#f4fbff", bodyColor: "#c8d7e4" },
  },
  scales: {
    x: {
      title: { display: true, text: "Datum och tid", color: "#9db2c5" },
      ticks: { color: "#9db2c5", autoSkip: true, maxTicksLimit: 6, maxRotation: 0 },
      grid: { color: "rgba(145, 171, 191, 0.08)" },
    },
    y: {
      type: "linear",
      position: "left",
      ticks: { color: "#f3a991", callback: (value) => value + " °C" },
      grid: { color: "rgba(145, 171, 191, 0.12)" },
    },
    y1: {
      type: "linear",
      position: "right",
      ticks: { color: "#a7d9b8", callback: (value) => value + " %" },
      grid: { drawOnChartArea: false },
    },
  },
};
