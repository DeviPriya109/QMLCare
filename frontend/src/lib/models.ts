import type { Classifier } from '../types';

/** Colours are checked for colour blindness in this order. Quantum models also get solid lines, classical ones dashed. */
export const MODELS: { id: Classifier; name: string; kind: 'Classical' | 'Quantum'; color: string; text: string }[] = [
  { id: 'LOGISTIC', name: 'Logistic regression', kind: 'Classical', color: '#1f6fb5', text: 'Draws a straight border between the classes. If this is enough, nothing more complex is needed.' },
  { id: 'FOREST', name: 'Random forest', kind: 'Classical', color: '#8a6100', text: '200 decision trees vote.' },
  { id: 'SVM', name: 'SVM', kind: 'Classical', color: '#12a37f', text: 'Support vector machine with an RBF kernel. The closest classical relative of the quantum kernel.' },
  { id: 'SVM_ALL', name: 'SVM, all columns', kind: 'Classical', color: '#655d68', text: 'The same SVM without squeezing the columns into a few numbers. It shows what the squeezing costs.' },
  { id: 'QUANTUM_KERNEL', name: 'Quantum kernel', kind: 'Quantum', color: '#8a2a68', text: 'A circuit measures how alike two rows are. An ordinary SVM then draws the border.' },
  { id: 'VQC', name: 'Variational classifier', kind: 'Quantum', color: '#d9480f', text: 'A circuit with adjustable angles, trained step by step like a small neural network.' },
];
export const modelOf = (id: Classifier) => MODELS.find((m) => m.id === id)!;
