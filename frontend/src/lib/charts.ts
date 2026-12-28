import { CategoryScale, Chart, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip } from 'chart.js';

Chart.register(CategoryScale, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip);
Chart.defaults.font.family = "'Public Sans Variable', sans-serif";
Chart.defaults.font.size = 12;
Chart.defaults.color = '#655d68';
Chart.defaults.maintainAspectRatio = false;
Chart.defaults.animation = false;
Chart.defaults.interaction = { ...Chart.defaults.interaction, mode: 'index', intersect: false };
Chart.defaults.plugins.legend.position = 'bottom';
Chart.defaults.plugins.legend.labels = { ...Chart.defaults.plugins.legend.labels, usePointStyle: true, pointStyle: 'line', pointStyleWidth: 28 };

export const axis = (title: string) => ({ title: { display: true, text: title }, grid: { color: '#ece9ed' }, border: { display: false } });
export const plainAxis = (title: string) => ({ title: { display: true, text: title }, grid: { display: false } });
