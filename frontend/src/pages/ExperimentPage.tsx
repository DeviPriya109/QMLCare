import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, Printer } from 'lucide-react';
import { useExperiment } from '../api/queries';
import { CircuitSection } from '../components/CircuitSection';
import { CurveChart } from '../components/CurveChart';
import { ScorePlot } from '../components/ScorePlot';
import { Button, PageHeader, QueryState } from '../components/ui';
import { dateTime, FEATURE_MAPS, seconds, spread } from '../lib/format';
import { modelOf, MODELS } from '../lib/models';
import { download, finding, scored, toCsv, type Row } from '../lib/report';
import { outputOf, type Classifier, type Experiment } from '../types';

export default function ExperimentPage() {
  const { id = '' } = useParams();
  return <QueryState query={useExperiment(id)}>{(experiment) => <Report key={id} experiment={experiment} />}</QueryState>;
}

const STEP_COUNT = 9;

function Report({ experiment }: { experiment: Experiment }) {
  const { settings, status, results } = experiment;
  const rows = scored(experiment);
  const done = status === 'DONE';
  const [circuits, noise, sizes] = [outputOf(experiment, 'CIRCUITS'), outputOf(experiment, 'NOISE'), outputOf(experiment, 'SIZES')];
  const modelsReady = MODELS.every(({ id }) => results.some((r) => r.step === id));
  const failed = results.filter((r) => r.error && ['CIRCUITS', 'NOISE', 'SIZES'].includes(r.step));
  return (
    <>
      <PageHeader title={experiment.datasetName}
        description={`Predicting "${settings.target}" from ${settings.rows} rows with ${settings.qubits} qubits, ${FEATURE_MAPS[settings.featureMap]} and ${settings.layers} trained layer${settings.layers > 1 ? 's' : ''}. ${dateTime(experiment.createdAt)}`}
        action={
          <div className="no-print flex flex-wrap gap-3">
            <Link to={`/datasets/${experiment.datasetId}`} className="link self-center text-sm">Change the settings</Link>
            <Button variant="secondary" disabled={!done || !rows.length} onClick={() => download('qmlcare-scores.csv', toCsv(rows))}><Download className="size-4" aria-hidden />Scores (CSV)</Button>
            <Button variant="secondary" disabled={!done} onClick={() => window.print()}><Printer className="size-4" aria-hidden />Print or save as PDF</Button>
          </div>
        } />

      {!done && (
        <div className="panel mb-6 p-4">
          <p role="status" className="font-medium">{status === 'QUEUED' ? 'Waiting for other experiments to finish.' : `Working: ${results.length} of ${STEP_COUNT} steps finished.`}</p>
          <progress className="mt-2 h-2 w-full accent-accent-600" aria-label="Progress" max={STEP_COUNT} value={results.length} />
        </div>
      )}
      {modelsReady && <p className="mb-6 max-w-4xl font-serif text-xl leading-relaxed">{finding(rows)}</p>}

      <section className="panel p-5">
        <h2 className="text-2xl font-semibold">Scores</h2>
        <p className="mt-1 mb-4 max-w-3xl text-sm text-muted">
          Average ± spread over 5 test parts, in percent. Every row is tested once, by a model that never saw it. Precision, recall and F1 count each class equally.
        </p>
        <div className="grid items-center gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <ScoreTable experiment={experiment} />
          {rows.length > 0 && <div><h3 className="mb-2 font-semibold">F1 with its spread</h3><ScorePlot rows={rows} /></div>}
        </div>
      </section>

      {rows.length > 0 && <Mistakes rows={rows} />}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {sizes && (
          <section className="panel p-5">
            <h2 className="text-2xl font-semibold">With less data</h2>
            <p className="mt-1 mb-4 text-sm text-muted">Accuracy when the models learn from fewer rows. The test rows stay the same.</p>
            <CurveChart curve={sizes} xTitle="Training rows" xLabel={String} label="Accuracy for different numbers of training rows" />
          </section>
        )}
        {noise && (
          <section className="panel p-5">
            <h2 className="text-2xl font-semibold">With noisy hardware</h2>
            <p className="mt-1 mb-4 text-sm text-muted">Simulated errors in two-qubit gates. Other gates fail ten times less often. Both models were tuned without noise.</p>
            <CurveChart curve={noise} xTitle="Error of a two-qubit gate" xLabel={(x) => `${+(x * 100).toFixed(1)}%`} label="Accuracy of the quantum models for different gate errors" />
          </section>
        )}
      </div>
      {circuits && <CircuitSection circuits={circuits} />}
      {failed.map((r) => <p key={r.step} role="alert" className="panel mt-6 p-4 text-sm text-critical">One part of the report is missing. {r.error}</p>)}

      <p className="mt-6 max-w-3xl text-sm text-muted">
        The quantum circuits ran on a simulator with 1,024 measurements each. These results describe this sample of this dataset only. They are not a medical tool.
      </p>
    </>
  );
}

function ScoreTable({ experiment }: { experiment: Experiment }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="border-b border-line">
          <tr>{['Model', 'Accuracy', 'Precision', 'Recall', 'F1', 'Time'].map((h, i) => <th key={h} scope="col" className={`th ${i ? 'number' : ''}`}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {MODELS.map(({ id, name, kind }) => {
            const result = outputOf(experiment, id);
            const error = experiment.results.find((r) => r.step === id)?.error;
            return (
              <tr key={id}>
                <th scope="row" className="td text-left font-semibold">{name}<span className="block text-xs font-normal text-muted">{kind}</span></th>
                {result ? <>
                  {[result.accuracy, result.precision, result.recall, result.f1].map((s, i) => <td key={i} className={`td number whitespace-nowrap ${i === 3 ? 'font-semibold' : ''}`}>{spread(s)}</td>)}
                  <td className="td number whitespace-nowrap">{seconds(result.seconds)}</td>
                </> : <td colSpan={5} className="td text-muted">{error ?? 'Waiting…'}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The confusion matrix of one model. */
function Mistakes({ rows }: { rows: Row[] }) {
  const [chosen, setChosen] = useState<Classifier>('QUANTUM_KERNEL');
  const { id, result } = rows.find((r) => r.id === chosen) ?? rows[0];
  return (
    <section className="panel mt-6 p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">Which mistakes?</h2>
          <p className="mt-1 text-sm text-muted">Each row of the sample, by its true class and by what the model said.</p>
        </div>
        <label className="text-sm font-semibold">Model
          <select className="input mt-1 min-w-56 font-normal" value={id} onChange={(e) => setChosen(e.target.value as Classifier)}>
            {rows.map((r) => <option key={r.id} value={r.id}>{modelOf(r.id).name}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-start gap-x-12 gap-y-6">
        <div className="max-w-full overflow-x-auto">
          <table className="border-separate border-spacing-1 text-center">
            <thead><tr><td />{result.classes.map((c) => <th key={c} scope="col" className="max-w-36 truncate px-2 pb-1 text-sm font-medium">said {c}</th>)}</tr></thead>
            <tbody>
              {result.confusion.map((line, i) => {
                const total = line.reduce((a, b) => a + b, 0);
                return (
                  <tr key={i}>
                    <th scope="row" className="max-w-44 truncate pr-3 text-right text-sm font-medium">is {result.classes[i]}</th>
                    {line.map((n, j) => {
                      const share = n / total;
                      return (
                        <td key={j} className="h-16 w-28 rounded tabular-nums" style={{ background: `color-mix(in oklab, ${i === j ? '#8a2a68' : '#b3261e'} ${Math.round(share * 85)}%, #f7f6f8)`, color: share > 0.5 ? 'white' : 'inherit' }}>
                          <span className="block text-lg font-semibold">{n}</span><span className="text-xs">{Math.round(share * 100)}%</span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="max-w-sm text-sm">
          <h3 className="font-semibold">Settings chosen in each test part</h3>
          <ol className="mt-1 list-inside list-decimal text-muted">{result.chosen.map((c, i) => <li key={i}>{c}</li>)}</ol>
        </div>
      </div>
    </section>
  );
}
