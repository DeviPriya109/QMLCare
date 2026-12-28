import { Line } from 'react-chartjs-2';
import { axis, plainAxis } from '../lib/charts';
import { modelOf } from '../lib/models';
import type { Classifier, Curve, Score } from '../types';

/** Accuracy of several models over training rows or gate errors. */
export function CurveChart({ curve, xTitle, xLabel, label }: { curve: Curve; xTitle: string; xLabel: (x: number) => string; label: string }) {
  const lines = Object.entries(curve.accuracy) as [Classifier, Score[]][];
  return (
    <>
      <div className="h-80">
        <Line role="img" aria-label={label}
          data={{
            labels: curve.x.map(xLabel),
            datasets: lines.map(([id, scores]) => {
              const { name, color, kind } = modelOf(id);
              return {
                label: name, data: scores.map((s) => s.mean * 100), borderColor: color, backgroundColor: color,
                borderWidth: 2, borderDash: kind === 'Classical' ? [6, 4] : [], pointRadius: 4,
              };
            }),
          }}
          options={{
            scales: { x: plainAxis(xTitle), y: { ...axis('Accuracy (%)'), max: 100 } },
            plugins: { tooltip: { callbacks: { label: (item) => `${item.dataset.label}: ${Number(item.raw).toFixed(1)}% ± ${(lines[item.datasetIndex][1][item.dataIndex].std * 100).toFixed(1)}` } } },
          }} />
      </div>
      <details className="mt-3 text-sm">
        <summary className="link w-fit cursor-pointer">Show the numbers</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full">
            <thead className="border-b border-line"><tr><th className="th">{xTitle}</th>{curve.x.map((x) => <th key={x} className="th number">{xLabel(x)}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {lines.map(([id, scores]) => (
                <tr key={id}><th scope="row" className="td text-left font-normal">{modelOf(id).name}</th>
                  {scores.map((s, i) => <td key={i} className="td number">{(s.mean * 100).toFixed(1)}%</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
