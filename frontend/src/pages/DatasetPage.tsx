import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDataset, useHistory, useStartExperiment } from '../api/queries';
import { NumberInput } from '../components/NumberInput';
import { Alert, Button, Field, PageHeader, QueryState } from '../components/ui';
import { count, dateTime, FEATURE_MAPS, percent } from '../lib/format';
import { modelOf } from '../lib/models';
import type { Column, Dataset, FeatureMap, Settings } from '../types';

export default function DatasetPage() {
  const { id = '' } = useParams();
  return <QueryState query={useDataset(id)}>{(dataset) => <Setup key={id} dataset={dataset} />}</QueryState>;
}

const KINDS = { number: 'Number', category: 'Category', text: 'Text, not used' };

/** How many numbers a column gives the models. A category gives one for each of its values. */
const width = (c: Column) => (c.kind === 'number' ? 1 : c.kind === 'category' ? c.distinct : 0);

function Setup({ dataset: { id, name, profile } }: { dataset: Dataset }) {
  const classesOf = (target: string) => profile.columns.find((c) => c.name === target)!.distinct;
  const features = (target: string, ignored: string[]) =>
    profile.columns.filter((c) => c.name !== target && !ignored.includes(c.name)).reduce((sum, c) => sum + width(c), 0);
  const [settings, setSettings] = useState<Settings>({
    target: profile.suggestedTarget, ignored: [], rows: Math.min(200, profile.rows), layers: 2, featureMap: 'ZZ',
    qubits: Math.max(2, Math.min(4, features(profile.suggestedTarget, []))),
  });
  const start = useStartExperiment(String(id));
  const navigate = useNavigate();
  const change = (changes: Partial<Settings>) => setSettings((current) => ({ ...current, ...changes }));
  const [least, most] = [Math.max(2, classesOf(settings.target)), Math.min(5, features(settings.target, settings.ignored))];
  const problem = most < least ? 'Too few columns are left. Keep more columns.'
    : settings.qubits < least ? `This target needs at least ${least} qubits, one for each class.`
      : settings.qubits > most ? `These columns fill at most ${most} qubits.` : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    start.mutate(settings, { onSuccess: (experiment) => navigate(`/experiments/${experiment.id}`) });
  };
  return (
    <>
      <PageHeader title={name} description={`${count(profile.rows, 'row')}, ${count(profile.columns.length, 'column')}`} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="panel self-start overflow-x-auto">
          <h2 className="px-4 pt-4 text-lg font-semibold">Columns</h2>
          <p className="px-4 pb-2 text-sm text-muted">Untick columns the models should not see, such as numbers that only identify a row.</p>
          <div className="max-h-[38rem] overflow-y-auto border-t border-line">
            <table className="w-full">
              <thead className="sticky top-0 bg-white shadow-[0_1px_0_var(--color-line)]">
                <tr><th className="th">Use</th><th className="th">Name</th><th className="th">Kind</th><th className="th number">Values</th><th className="th number">Missing</th><th className="th">Examples</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {profile.columns.map((c) => {
                  const isTarget = c.name === settings.target;
                  const used = !isTarget && c.kind !== 'text' && !settings.ignored.includes(c.name);
                  return (
                    <tr key={c.name} className={isTarget ? 'bg-accent-50' : ''}>
                      <td className="td">
                        <input type="checkbox" className="size-4 accent-accent-600" aria-label={`Use ${c.name}`} checked={used} disabled={isTarget || c.kind === 'text'}
                          onChange={() => change({ ignored: used ? [...settings.ignored, c.name] : settings.ignored.filter((n) => n !== c.name) })} />
                      </td>
                      <th scope="row" className="td text-left font-medium">{c.name}</th>
                      <td className="td text-muted">{isTarget ? 'To predict' : KINDS[c.kind]}</td>
                      <td className="td number">{c.distinct}</td>
                      <td className="td number">{c.missing}</td>
                      <td className="td max-w-52 truncate text-muted">{c.examples.join(', ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-5">
          <form onSubmit={submit} className="panel space-y-4 p-4">
            <h2 className="text-lg font-semibold">New experiment</h2>
            <Field label="Column to predict">
              <select className="input" value={settings.target} onChange={(e) => change({ target: e.target.value })}>
                {profile.targets.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Rows" hint="A random sample with the same mix of classes. More rows take longer.">
              <NumberInput min={60} max={Math.min(300, profile.rows)} value={settings.rows} onChange={(rows) => change({ rows })} />
            </Field>
            <Field label="Qubits" error={problem} hint="The columns are squeezed into this many numbers.">
              <select className="input" value={settings.qubits} onChange={(e) => change({ qubits: Number(e.target.value) })}>
                {[2, 3, 4, 5].map((q) => <option key={q}>{q}</option>)}
              </select>
            </Field>
            <Field label="Encoding" hint={settings.featureMap === 'ZZ' ? 'Entangles the qubits and also encodes products of features.' : 'One rotation for each feature. The shortest circuit.'}>
              <select className="input" value={settings.featureMap} onChange={(e) => change({ featureMap: e.target.value as FeatureMap })}>
                <option value="ZZ">ZZ</option><option value="ANGLE">Angle</option>
              </select>
            </Field>
            <Field label="Trained layers" hint="Only for the variational classifier.">
              <select className="input" value={settings.layers} onChange={(e) => change({ layers: Number(e.target.value) })}>
                {[1, 2, 3].map((l) => <option key={l}>{l}</option>)}
              </select>
            </Field>
            <Alert error={start.error} />
            <Button type="submit" busy={start.isPending} disabled={!!problem} className="w-full">Compare models</Button>
          </form>
          <History datasetId={String(id)} />
        </div>
      </div>
    </>
  );
}

function History({ datasetId }: { datasetId: string }) {
  const { data = [] } = useHistory(datasetId);
  if (data.length === 0) return null;
  return (
    <section className="panel p-4">
      <h2 className="text-lg font-semibold">Earlier experiments</h2>
      <ul className="mt-1 divide-y divide-line text-sm">
        {data.map((e) => (
          <li key={e.id} className="py-2.5 last:pb-0">
            <Link to={`/experiments/${e.id}`} className="link">{dateTime(e.createdAt)}</Link>
            <p className="text-muted">{FEATURE_MAPS[e.settings.featureMap]}, {e.settings.qubits} qubits, {e.settings.rows} rows</p>
            <p>{e.status !== 'DONE' ? 'Running' : e.bestModel ? `Best: ${modelOf(e.bestModel).name}, F1 ${percent(e.bestF1!)}` : 'No model could be trained'}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
