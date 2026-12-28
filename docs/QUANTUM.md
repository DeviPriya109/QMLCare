# The quantum models

Both models start in the same way: a circuit turns the features of a row into a quantum state. The circuits are in `trainer/app/circuits.py`.

## Encoding

| Encoding | Gates | Idea |
|---|---|---|
| Angle | One RY for each qubit | Each feature turns one qubit. No entanglement, so an ordinary computer could calculate this directly. |
| ZZ | H, RZ, and CX-RZ-CX between neighbours, twice | Also encodes products of neighbouring features and entangles the qubits. |

The ZZ encoding follows the idea of Qiskit's `ZZFeatureMap` but multiplies the features directly, `x0 * x1`, and only links neighbours.

**How far a feature turns its qubit matters a lot.** If it turns too far, all rows look different from each other and nothing can be learned. In a first trial on breast cancer data, the quantum kernel with ZZ encoding fell from 96.5% to 76.5% accuracy when the scale went from 0.25 to 1. So the scale (0.25, 0.5 or 1) is chosen on the training rows, like a setting of a classical model.

## Quantum kernel classifier

![Quantum kernel circuit](screenshots/circuit.jpg)

1. Encode row x, then undo the encoding of row y.
2. Measure all qubits. The share of runs in which all are 0 says how alike x and y are: 1 for equal rows, near 0 for very different ones.
3. Do this for all pairs. An ordinary SVM uses this table of likeness to draw the border between the classes.

**Shortcut:** 160 training rows would need 12,720 circuits. The simulator can return the whole state of a row, and the same chance follows from two states: `tr(state_x * state_y)`. So one run for each row is enough. The 1,024 measurements are then drawn at random from this chance, which gives the same distribution as running the circuit. A test compares the shortcut with the real circuit, with and without noise.

### What measuring costs

A chance estimated from 1,024 runs is off by up to about 1.6 points (one standard deviation). When all rows look rather alike, this hides small differences. Accuracy of the quantum kernel (`python shot_study.py`):

| Dataset, encoding | 256 runs | 1,024 runs | 8,192 runs | Exact |
|---|---:|---:|---:|---:|
| Breast cancer, angle | 94.0% | 92.0% | 94.0% | 93.0% |
| Breast cancer, ZZ | 92.5% | 90.5% | 94.0% | 94.5% |
| Wine, angle | 97.2% | 96.6% | 96.1% | 97.7% |
| Wine, ZZ | 95.0% | 96.1% | 97.2% | 97.2% |
| Two moons, angle | 89.5% | 90.5% | 91.5% | 97.5% |
| Two moons, ZZ | 83.5% | 91.5% | 92.0% | 96.0% |

In all six cases, exact values beat 1,024 runs. The columns between them do not rise steadily, because the test parts are small and add their own randomness. The effect is clearest for two moons. A real quantum computer cannot give exact values, so the app uses 1,024 runs.

## Variational quantum classifier

A small neural network made of gates:

1. The encoding turns a row into a state.
2. Trained layers follow: RY and RZ on each qubit with adjustable angles, then CX gates. With 4 qubits and 2 layers there are 20 angles.
3. One qubit is read for each class. Its average lies between 1 (always 0) and -1 (always 1).
4. `score = weight * average + bias`. The class with the highest score wins.

**Training** takes 60 steps with the Adam method. The slope of each angle comes from the *parameter-shift rule*: run the circuit with the angle a quarter turn higher and lower, and halve the difference. This is exact, and it would also work on a real quantum computer.

**Shortcut:** training would need millions of circuit runs. The trained layers are the same for every row, so `vqc.py` calculates their matrix with NumPy and applies it to all rows at once. Tests compare the matrix with Qiskit and the slopes with small finite steps. The final predictions run in Qiskit Aer with 1,024 measurements.

## Noise

After each CX gate, the two qubits are scrambled with a chance p (depolarizing error). H and RY gates have p / 10. RZ has no error, because real machines only shift a clock for it. The report tests p from 0% to 10%.

Both models are tuned without noise. Then the kernel is measured again with noise, for training and test rows, and the trained variational circuit predicts with noise. Small amounts of noise often change little: they shrink all signals by a similar amount, and the order of the scores survives. Real hardware also has readout errors, crosstalk and errors that drift over time, which are not simulated.

## Circuit size

Depth and gates are counted after Qiskit has translated the circuit into the gates of common hardware (RZ, SX, X, CX), as if all qubits were connected. On a real chip, some CX gates would need extra SWAP gates.

## Why there is no quantum advantage here

Five qubits are described by 32 numbers. A laptop calculates that faster than any quantum computer can be started. An advantage would need circuits that cannot be simulated *and* data that suits them. QMLCare is made to understand and measure these models, not to promise that.
