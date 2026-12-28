export interface User { id: number; fullName: string; email: string }

export interface DatasetOverview { id: number; name: string; rows: number; columns: number; experiments: number; createdAt: string }
export interface Column { name: string; kind: 'number' | 'category' | 'text'; distinct: number; missing: number; examples: string[] }
export interface Profile { rows: number; columns: Column[]; targets: string[]; suggestedTarget: string }
export interface Dataset { id: number; name: string; profile: Profile }

export type FeatureMap = 'ANGLE' | 'ZZ';
export interface Settings { target: string; ignored: string[]; rows: number; qubits: number; layers: number; featureMap: FeatureMap }

export type Classifier = 'LOGISTIC' | 'FOREST' | 'SVM' | 'SVM_ALL' | 'QUANTUM_KERNEL' | 'VQC';

/** Average and spread over the 5 test parts. */
export interface Score { mean: number; std: number }
export interface ModelResult {
  accuracy: Score;
  precision: Score;
  recall: Score;
  f1: Score;
  classes: string[];
  confusion: number[][];
  chosen: string[];
  seconds: number;
}
export interface Curve { x: number[]; accuracy: Partial<Record<Classifier, Score[]>> }

export interface Gate { name: string; qubits: number[]; label: string | null; part: 'data' | 'trained'; column: number }
export interface CircuitSize { qubits: number; depth: number; twoQubitGates: number; gates: number; trainedAngles: number }
export interface CircuitInfo { gates: Gate[]; size: CircuitSize; scaling: CircuitSize[] }
export interface Circuits { kernel: CircuitInfo; vqc: CircuitInfo }

interface Output extends Record<Classifier, ModelResult> { CIRCUITS: Circuits; NOISE: Curve; SIZES: Curve }
export type Step = keyof Output;
export interface StepResult { step: Step; output: unknown; error: string | null }

export type Status = 'QUEUED' | 'RUNNING' | 'DONE';
export interface Experiment {
  id: number;
  datasetId: number;
  datasetName: string;
  status: Status;
  settings: Settings;
  createdAt: string;
  results: StepResult[];
}
export interface ExperimentSummary { id: number; status: Status; settings: Settings; createdAt: string; bestModel: Classifier | null; bestF1: number | null }

/** The finished output of one step, or undefined. */
export const outputOf = <S extends Step>(experiment: Pick<Experiment, 'results'>, step: S) =>
  (experiment.results.find((r) => r.step === step)?.output ?? undefined) as Output[S] | undefined;
