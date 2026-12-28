import { PageHeader } from '../components/ui';
import { MODELS } from '../lib/models';

const STEPS = [
  ['Clean', 'Gaps are filled, categories become 0/1 columns, and all columns are brought to the same scale. Text columns are left out.'],
  ['Squeeze', 'PCA combines all columns into a few numbers, one for each qubit. All models except "SVM, all columns" get these same numbers.'],
  ['Split', 'The rows are split into 5 parts. Each part is tested once, with models that learned from the other 4. Cleaning and squeezing are learned from those 4 parts as well.'],
  ['Tune', 'Each SVM may try 12 settings, using only the rows it learns from. The variational classifier tries 3 scales for its input.'],
  ['Test', 'All models predict the same test rows. The report shows the average and how much it differs between the 5 parts.'],
];

const LIMITS = [
  ['Simulator', 'The circuits run on Qiskit Aer. Real quantum computers have more kinds of errors than the simple noise model used here.'],
  ['Few qubits, few rows', 'Up to 5 qubits and 300 rows. An ordinary computer handles this easily, so nothing here can show a quantum advantage.'],
  ['Small tests', 'With 200 rows, each part has 40 test rows, so one more mistake changes accuracy by 2.5 points. Treat small gaps as noise.'],
  ['Not a medical tool', 'The breast cancer data is a well-known practice dataset. Nothing here has been checked for use with patients.'],
];

const List = ({ items, ordered }: { items: string[][]; ordered?: boolean }) => (
  <dl className="mt-3 divide-y divide-line border-y border-line">
    {items.map(([name, text], i) => (
      <div key={name} className="grid gap-x-6 py-3 sm:grid-cols-[13rem_1fr]"><dt className="font-semibold">{ordered && `${i + 1}. `}{name}</dt><dd className="text-muted">{text}</dd></div>
    ))}
  </dl>
);

export default function MethodsPage() {
  return (
    <div className="max-w-4xl">
      <PageHeader title="How it works" description="The goal is a fair comparison: same rows, same features, same tests." />
      <h2 className="text-2xl font-semibold">The models</h2>
      <List items={MODELS.map(({ name, text }) => [name, text])} />
      <h2 className="mt-10 text-2xl font-semibold">From table to report</h2>
      <List ordered items={STEPS} />
      <h2 className="mt-10 text-2xl font-semibold">What the results cannot say</h2>
      <List items={LIMITS} />
    </div>
  );
}
