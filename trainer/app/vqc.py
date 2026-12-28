"""Variational quantum classifier: a circuit with adjustable angles, trained like a small neural network.

1. The feature map turns a row into a quantum state.
2. Trained layers rotate this state.
3. Qubit k is read out for class k: its average Z value lies between 1 (always 0) and -1 (always 1).
4. score of class k = weight * Z_k + bias_k, and the highest score wins.

Training follows the slope of the error. The slope of each angle comes from the parameter-shift rule: run the
circuit with the angle a quarter turn higher and lower, and halve the difference. This is exact and would also work
on a real quantum computer. Training uses exact averages; predictions use Qiskit Aer with SHOTS measurements.
"""

import numpy as np

from .circuits import SHOTS, angle_count, bindings, feature_map, simulator, trained_layers
from .models import FeatureMap
from .quantum_kernel import pure_states

STEPS = 60
SPEED = 0.1


class Vqc:
    def __init__(self, kind: FeatureMap, qubits: int, layers: int, classes: int, seed: int = 0):
        self.kind, self.qubits, self.layers, self.classes = kind, qubits, layers, classes
        random = np.random.default_rng(seed)
        self.angles = random.uniform(-0.3, 0.3, angle_count(qubits, layers))
        self.weight, self.bias = 3.0, np.zeros(classes)

    def fit(self, rows: np.ndarray, labels: np.ndarray) -> "Vqc":
        states = pure_states(self.kind, rows)  # they do not change during training, so once is enough
        wanted = np.eye(self.classes)[labels]
        shifts = np.pi / 2 * np.eye(len(self.angles))
        optimizer = Adam(len(self.angles) + 1 + self.classes)
        for _ in range(STEPS):
            variants = np.concatenate([[self.angles], self.angles + shifts, self.angles - shifts])
            z, higher, lower = np.split(self.averages(states, variants), [1, 1 + len(shifts)])
            z = z[0]
            # The error is cross-entropy; its slope at the scores is simply (guessed share - wanted share).
            slope = (softmax(self.weight * z + self.bias) - wanted) / len(labels)
            angle_slopes = self.weight * np.einsum("nk,ank->a", slope, (higher - lower) / 2)
            step = optimizer.step(np.concatenate([angle_slopes, [np.sum(slope * z)], slope.sum(axis=0)]))
            self.angles = self.angles - step[:len(self.angles)]
            self.weight -= step[len(self.angles)]
            self.bias = self.bias - step[len(self.angles) + 1:]
        return self

    def averages(self, states: np.ndarray, variants: np.ndarray) -> np.ndarray:
        """Exact Z of the first qubits, shape (variants, rows, classes)."""
        after = np.einsum("vij,nj->vni", unitaries(self.qubits, self.layers, variants), states, optimize=True)
        chance = np.abs(after) ** 2
        return chance @ self._signs()

    def predict(self, rows: np.ndarray, error: float = 0) -> np.ndarray:
        """Runs the trained circuit in Qiskit Aer, with measurements and, if wanted, with noise."""
        trained = trained_layers(self.qubits, self.layers)
        circuit = feature_map(self.kind, self.qubits).compose(trained.assign_parameters(self.angles))
        circuit.measure_all()
        result = simulator(error).run(circuit, shots=SHOTS, parameter_binds=bindings(circuit, rows)).result()
        z = np.zeros((len(rows), self.classes))
        for row in range(len(rows)):
            for bits, count in result.get_counts(row).items():
                z[row] += count / SHOTS * self._signs()[int(bits, 2)]
        return np.argmax(self.weight * z + self.bias, axis=1)

    def _signs(self) -> np.ndarray:
        """For each result and class: 1 if the qubit of this class is 0, otherwise -1."""
        return 1 - 2 * (np.arange(2**self.qubits)[:, None] >> np.arange(self.classes) & 1)


def unitaries(qubits: int, layers: int, variants: np.ndarray) -> np.ndarray:
    """The matrix of the trained layers for many sets of angles at once. test_quantum.py compares it with Qiskit."""
    size = 2**qubits
    matrix = np.broadcast_to(np.eye(size, dtype=complex), (len(variants), size, size)).copy()
    basis = np.arange(size)
    angles = iter(variants.T)

    def ry(q: int, angle: np.ndarray) -> None:
        zero = basis[basis >> q & 1 == 0]
        one = zero | 1 << q
        cos, sin = np.cos(angle / 2)[:, None, None], np.sin(angle / 2)[:, None, None]
        a, b = matrix[:, zero], matrix[:, one]
        matrix[:, zero], matrix[:, one] = cos * a - sin * b, sin * a + cos * b

    def rz(q: int, angle: np.ndarray) -> None:
        sign = 2 * (basis >> q & 1) - 1
        matrix[:] = np.exp(0.5j * angle[:, None] * sign)[:, :, None] * matrix

    for _ in range(layers):
        for q in range(qubits):
            ry(q, next(angles))
        for q in range(qubits):
            rz(q, next(angles))
        for q in range(qubits - 1):
            matrix = matrix[:, np.where(basis >> q & 1, basis ^ 1 << q + 1, basis)]
    for q in range(qubits):
        ry(q, next(angles))
    return matrix


def softmax(scores: np.ndarray) -> np.ndarray:
    powers = np.exp(scores - scores.max(axis=1, keepdims=True))
    return powers / powers.sum(axis=1, keepdims=True)


class Adam:
    """Gradient descent that adapts the step size of each number."""

    def __init__(self, size: int):
        self.mean, self.square, self.count = np.zeros(size), np.zeros(size), 0

    def step(self, slope: np.ndarray) -> np.ndarray:
        self.count += 1
        self.mean = 0.9 * self.mean + 0.1 * slope
        self.square = 0.999 * self.square + 0.001 * slope**2
        return SPEED * (self.mean / (1 - 0.9**self.count)) / (np.sqrt(self.square / (1 - 0.999**self.count)) + 1e-8)
