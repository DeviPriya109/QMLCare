import { outputOf, type Classifier, type Experiment, type ModelResult } from '../types';
import { percent } from './format';
import { MODELS } from './models';

export interface Row { id: Classifier; result: ModelResult }

export const scored = (experiment: Pick<Experiment, 'results'>): Row[] =>
  MODELS.flatMap(({ id }) => {
    const result = outputOf(experiment, id);
    return result ? [{ id, result }] : [];
  });

/** The main finding in words. A difference smaller than the spread between the folds is not called a win. */
export function finding(rows: Row[]): string {
  const best = (kind: 'Classical' | 'Quantum') =>
    rows.filter((r) => MODELS.find((m) => m.id === r.id)!.kind === kind)
      .reduce<Row | null>((a, b) => (!a || b.result.f1.mean > a.result.f1.mean ? b : a), null);
  const [classical, quantum] = [best('Classical'), best('Quantum')];
  if (!classical || !quantum) return 'There are not enough results to compare classical and quantum models.';
  const describe = ({ id, result }: Row) => `${MODELS.find((m) => m.id === id)!.name} (F1 ${percent(result.f1.mean)})`;
  const gap = classical.result.f1.mean - quantum.result.f1.mean;
  const [first, second] = gap >= 0 ? [classical, quantum] : [quantum, classical];
  const start = `Best classical model: ${describe(classical)}. Best quantum model: ${describe(quantum)}.`;
  const noise = Math.max(first.result.f1.std, second.result.f1.std);
  return Math.abs(gap) <= noise
    ? `${start} The gap is smaller than the spread between the test parts, so this data does not show a clear winner.`
    : `${start} The ${gap > 0 ? 'classical' : 'quantum'} model is ahead by more than the spread between the test parts.`;
}

const cell = (value: string | number) => (/[",\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value));

export function toCsv(rows: Row[]): string {
  const metrics = ['accuracy', 'precision', 'recall', 'f1'] as const;
  const header = ['model', 'kind', ...metrics.flatMap((m) => [`${m}_mean`, `${m}_std`]), 'seconds'];
  const lines = rows.map(({ id, result }) => {
    const { name, kind } = MODELS.find((m) => m.id === id)!;
    return [name, kind, ...metrics.flatMap((m) => [result[m].mean.toFixed(4), result[m].std.toFixed(4)]), result.seconds.toFixed(2)];
  });
  return [header, ...lines].map((line) => line.map(cell).join(',')).join('\n') + '\n';
}

export function download(name: string, text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}
