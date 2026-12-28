import { useState } from 'react';
import { Line } from 'react-chartjs-2';
import { axis, plainAxis } from '../lib/charts';
import { modelOf } from '../lib/models';
import type { CircuitInfo, Circuits, Gate } from '../types';

const [COLUMN, ROW, LEFT] = [38, 40, 44];
const PART_COLORS = { data: '#655d68', trained: '#d9480f' };

function explain({ name, qubits, label, part }: Gate): string {
  const [a, b] = qubits;
  if (name === 'h') return `H: puts qubit ${a} into an equal mix of 0 and 1.`;
  if (name === 'cx') return `CX: flips qubit ${b} if qubit ${a} is 1. This links the two qubits.`;
  const turns = `${name.toUpperCase()}: turns qubit ${a} by`;
  if (part === 'trained') return `${turns} the learned angle ${label}.`;
  return `${turns} ${label}. Here ${label!.includes('y') ? 'y is the row to compare with, and the minus sign undoes its encoding' : 'x is the row, one number for each qubit'}.`;
}

function Drawing({ circuit }: { circuit: CircuitInfo }) {
  const [active, setActive] = useState<Gate | null>(null);
  const width = LEFT + (Math.max(...circuit.gates.map((g) => g.column)) + 1) * COLUMN + 20;
  const y = (qubit: number) => qubit * ROW + ROW / 2;
  return (
    <figure>
      <div className="overflow-x-auto rounded-md border border-line p-2" tabIndex={0} aria-label="Circuit, scrolls sideways">
        <svg className="circuit" width={width} height={circuit.size.qubits * ROW} viewBox={`0 0 ${width} ${circuit.size.qubits * ROW}`} role="img" onMouseLeave={() => setActive(null)}
          aria-label={`Quantum circuit with ${circuit.size.qubits} qubits and ${circuit.gates.length} gates`}>
          {Array.from({ length: circuit.size.qubits }, (_, q) => (
            <g key={q}>
              <text x={6} y={y(q) + 4} fontSize="13" fill="#241f26">q{q}</text>
              <line x1={LEFT - 10} x2={width} y1={y(q)} y2={y(q)} stroke="#c4bdc7" />
            </g>
          ))}
          {circuit.gates.map((gate, i) => {
            const x = LEFT + gate.column * COLUMN + COLUMN / 2;
            const color = PART_COLORS[gate.part];
            const [a, b = a] = gate.qubits;
            return (
              <g key={i} onMouseEnter={() => setActive(gate)} opacity={!active || active === gate ? 1 : 0.4}>
                <rect x={x - COLUMN / 2} y={y(Math.min(a, b)) - 15} width={COLUMN} height={Math.abs(b - a) * ROW + 30} fill="transparent" />
                {gate.name === 'cx' ? (
                  <g stroke={color} strokeWidth={2}>
                    <line x1={x} x2={x} y1={y(a)} y2={y(b)} />
                    <circle cx={x} cy={y(a)} r={4} fill={color} />
                    <circle cx={x} cy={y(b)} r={9} fill="white" />
                    <path d={`M${x - 9} ${y(b)}h18M${x} ${y(b) - 9}v18`} />
                  </g>
                ) : (
                  <>
                    <rect x={x - 14} y={y(a) - 13} width={28} height={26} rx={3} fill={color} />
                    <text x={x} y={y(a) + 4} textAnchor="middle" fontSize="12" fontWeight="600" fill="white">{gate.name.toUpperCase()}</text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="mt-2 min-h-5 text-sm">{active ? explain(active) : <span className="text-muted">Point at a gate to see what it does.</span>}</figcaption>
    </figure>
  );
}

export function CircuitSection({ circuits }: { circuits: Circuits }) {
  const [shown, setShown] = useState<'kernel' | 'vqc'>('kernel');
  const tabs = [['kernel', 'QUANTUM_KERNEL'], ['vqc', 'VQC']] as const;
  const { size, scaling } = circuits[shown];
  const growth = (key: 'depth' | 'twoQubitGates', title: string) => (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-2 h-56">
        <Line role="img" aria-label={`${title} for 2 to 8 qubits`}
          data={{ labels: scaling.map((s) => s.qubits), datasets: tabs.map(([tab, id]) => ({ label: modelOf(id).name, data: circuits[tab].scaling.map((s) => s[key]), borderColor: modelOf(id).color, backgroundColor: modelOf(id).color, borderWidth: 2, pointRadius: 4 })) }}
          options={{ scales: { x: plainAxis('Qubits'), y: { ...axis(''), beginAtZero: true } } }} />
      </div>
    </div>
  );
  return (
    <section className="panel mt-6 p-5">
      <h2 className="text-2xl font-semibold">The quantum circuits</h2>
      <div className="mt-3 mb-4 flex flex-wrap gap-2" role="group" aria-label="Circuit to show">
        {tabs.map(([tab, id]) => (
          <button key={tab} type="button" aria-pressed={shown === tab} onClick={() => setShown(tab)}
            className="min-h-10 rounded-md border border-line px-4 text-sm font-semibold text-muted aria-pressed:border-accent-600 aria-pressed:bg-accent-50 aria-pressed:text-accent-700">
            {modelOf(id).name}
          </button>
        ))}
      </div>
      <p className="mb-3 max-w-3xl text-sm text-muted">
        {shown === 'kernel'
          ? 'The first half encodes row x, the second half undoes the encoding of row y. If the rows are alike, every qubit returns to 0.'
          : 'Grey gates encode the row. Orange gates have learned angles. At the end, one qubit is read for each class.'}
      </p>
      <Drawing key={shown} circuit={circuits[shown]} />
      <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
        {[['Qubits', size.qubits], ['Depth', size.depth], ['Two-qubit gates', size.twoQubitGates], ['All gates', size.gates], ['Learned angles', size.trainedAngles]].map(([name, value]) => (
          <div key={name}><dt className="text-sm text-muted">{name}</dt><dd className="font-serif text-2xl font-semibold">{value}</dd></div>
        ))}
      </dl>
      <p className="mt-2 max-w-3xl text-sm text-muted">
        Counted after translation into the gates of real hardware (RZ, SX, X, CX), as if every qubit were connected to every other. Depth is the
        number of steps that must follow each other. More depth and more two-qubit gates mean more errors on a real machine.
      </p>
      <div className="mt-6 grid gap-8 md:grid-cols-2">{growth('depth', 'Depth with more qubits')}{growth('twoQubitGates', 'Two-qubit gates with more qubits')}</div>
    </section>
  );
}
