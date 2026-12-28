import { describe, expect, it } from 'vitest';
import type { Classifier, ModelResult } from '../types';
import { finding, scored, toCsv, type Row } from './report';

const row = (id: Classifier, mean: number, std = 0.02): Row => {
  const score = { mean, std };
  return { id, result: { accuracy: score, precision: score, recall: score, f1: score, classes: [], confusion: [], chosen: [], seconds: 1.234 } as ModelResult };
};

describe('finding', () => {
  it('only calls a winner when the gap is larger than the spread', () => {
    expect(finding([row('SVM', 0.9), row('VQC', 0.89)])).toContain('does not show a clear winner');
    expect(finding([row('SVM', 0.9), row('VQC', 0.8)])).toContain('The classical model is ahead');
    expect(finding([row('SVM', 0.8), row('VQC', 0.9)])).toContain('The quantum model is ahead');
  });
  it('names the best model of each kind', () => {
    expect(finding([row('LOGISTIC', 0.7), row('FOREST', 0.95), row('QUANTUM_KERNEL', 0.9), row('VQC', 0.6)]))
      .toMatch('Best classical model: Random forest (F1 95.0%). Best quantum model: Quantum kernel (F1 90.0%).');
  });
  it('says when a kind is missing', () => {
    expect(finding([row('SVM', 0.9)])).toContain('not enough results');
  });
});

it('exports scores and quotes names with commas', () => {
  const [header, first] = toCsv([row('SVM_ALL', 0.9)]).split('\n');
  expect(header.split(',')).toHaveLength(11);
  expect(first).toBe('"SVM, all columns",Classical,0.9000,0.0200,0.9000,0.0200,0.9000,0.0200,0.9000,0.0200,1.23');
});

it('lists models in a fixed order and skips failed ones', () => {
  const results = [{ step: 'VQC', output: {}, error: null }, { step: 'SVM', output: null, error: 'x' }, { step: 'LOGISTIC', output: {}, error: null }] as never;
  expect(scored({ results }).map((r) => r.id)).toEqual(['LOGISTIC', 'VQC']);
});
