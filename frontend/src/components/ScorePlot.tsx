import { percent, spread } from '../lib/format';
import { modelOf } from '../lib/models';
import type { Row } from '../lib/report';

const [WIDTH, LEFT, RIGHT, ROW] = [460, 155, 58, 38];

/** F1 of each model as a dot, with a line for the spread between the 5 test parts. */
export function ScorePlot({ rows }: { rows: Row[] }) {
  const lowest = Math.min(...rows.map(({ result: { f1 } }) => f1.mean - f1.std));
  const from = Math.max(0, Math.floor(lowest * 10 - 0.2) / 10);
  const x = (value: number) => LEFT + ((Math.min(value, 1) - from) / (1 - from)) * (WIDTH - LEFT - RIGHT);
  const height = rows.length * ROW + 30;
  const ticks = Array.from({ length: Math.round((1 - from) * 10) + 1 }, (_, i) => from + i / 10);
  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} className="w-full max-w-2xl" role="img" aria-label="F1 of each model; the numbers are in the table">
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={x(tick)} x2={x(tick)} y1={0} y2={height - 24} stroke="#ece9ed" />
          <text x={x(tick)} y={height - 8} textAnchor="middle" fontSize="12" fill="#655d68">{percent(tick, 0)}</text>
        </g>
      ))}
      {rows.map(({ id, result: { f1 } }, i) => {
        const { name, kind, color } = modelOf(id);
        const y = i * ROW + ROW / 2;
        return (
          <g key={id}>
            <title>{`${name}: F1 ${spread(f1)} %`}</title>
            <rect x={0} y={y - ROW / 2} width={WIDTH} height={ROW} fill="transparent" />
            <text x={LEFT - 14} y={y + 4} textAnchor="end" fontSize="13" fill="#241f26" fontWeight={kind === 'Quantum' ? 700 : 400}>{name}</text>
            <line x1={x(f1.mean - f1.std)} x2={x(f1.mean + f1.std)} y1={y} y2={y} stroke={color} strokeWidth={3} strokeLinecap="round" opacity={0.45} />
            <circle cx={x(f1.mean)} cy={y} r={6} fill={color} stroke="white" strokeWidth={2} />
            <text x={WIDTH - RIGHT + 12} y={y + 4} fontSize="13" fill="#241f26">{percent(f1.mean)}</text>
          </g>
        );
      })}
    </svg>
  );
}
