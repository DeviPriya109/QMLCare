import { useNavigate, Link } from 'react-router-dom';
import { Trash2, Upload } from 'lucide-react';
import { useAddDataset, useDatasets, useDeleteDataset } from '../api/queries';
import { Alert, PageHeader, QueryState } from '../components/ui';
import { count, dateTime } from '../lib/format';

const EXAMPLES = [
  { id: 'breast-cancer', name: 'Breast cancer', text: '569 tumours, 30 measurements, benign or malignant. Public data from Wisconsin.' },
  { id: 'wine', name: 'Wine', text: '178 wines from three growers, 13 chemical measurements.' },
  { id: 'moons', name: 'Two moons', text: '300 artificial points that no straight line can separate.' },
];

export default function DatasetsPage() {
  const datasets = useDatasets();
  const add = useAddDataset();
  const remove = useDeleteDataset();
  const navigate = useNavigate();
  const open = (source: File | string) => add.mutate(source, { onSuccess: ({ id }) => navigate(`/datasets/${id}`) });
  return (
    <>
      <PageHeader title="Datasets" description="Each dataset is a table with one row for each case and one column that says which class it belongs to." />
      <div className="mb-4 empty:hidden"><Alert error={add.error ?? remove.error} /></div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="panel self-start">
          <QueryState query={datasets}>
            {(items) => items.length === 0 ? (
              <p className="px-6 py-14 text-center text-muted">No datasets yet. Upload a file or add an example.</p>
            ) : (
              <ul className="divide-y divide-line">
                {items.map((d) => (
                  <li key={d.id} className="flex items-center gap-4 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <Link to={`/datasets/${d.id}`} className="link break-words">{d.name}</Link>
                      <p className="text-sm text-muted">{count(d.rows, 'row')}, {count(d.columns, 'column')}, {count(d.experiments, 'experiment')}. Added {dateTime(d.createdAt)}</p>
                    </div>
                    <button type="button" aria-label={`Delete ${d.name}`} disabled={remove.isPending}
                      className="grid size-10 place-items-center rounded-md text-muted hover:bg-canvas hover:text-critical"
                      onClick={() => confirm(`Delete "${d.name}" and its experiments?`) && remove.mutate(d.id)}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </div>
        <div className="space-y-5">
          <section className="panel p-4">
            <h2 className="text-lg font-semibold">Upload a CSV file</h2>
            <p className="mt-1 mb-3 text-sm text-muted">Column names in the first line, 60 to 5,000 rows, up to 2 MB. Do not upload data that could identify people.</p>
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-accent-600 px-4 text-sm font-semibold text-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-600 hover:bg-accent-700">
              <Upload className="size-4" aria-hidden />{add.isPending ? 'Please wait…' : 'Choose a file'}
              <input type="file" accept=".csv,text/csv" className="sr-only" disabled={add.isPending}
                onChange={(event) => { const file = event.target.files?.[0]; if (file) open(file); event.target.value = ''; }} />
            </label>
          </section>
          <section className="panel p-4">
            <h2 className="text-lg font-semibold">Or start with an example</h2>
            <ul className="mt-2 divide-y divide-line">
              {EXAMPLES.map(({ id, name, text }) => (
                <li key={id} className="py-3 last:pb-0">
                  <button type="button" className="link min-h-6" disabled={add.isPending} onClick={() => open(id)}>{name}</button>
                  <p className="text-sm text-muted">{text}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
