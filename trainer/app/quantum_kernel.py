"""Quantum kernel classifier: a quantum circuit measures how alike two rows are, and an ordinary SVM does the rest.

The likeness of rows x and y is the chance that all qubits return to 0 after encoding x and un-encoding y
(circuits.kernel_circuit). Running that circuit for each pair would need thousands of runs. The simulator gives the
whole state of each row, so the same chance follows from one run per row: tr(state_x * state_y). This also holds
with our noise, because a depolarizing error can be moved past the gate it belongs to. test_quantum.py checks both
against the real circuit.
"""

import numpy as np
from qiskit import QuantumCircuit

from .circuits import SHOTS, bindings, feature_map, simulator
from .models import FeatureMap


def pure_states(kind: FeatureMap, rows: np.ndarray) -> np.ndarray:
    """The quantum state of each row without noise, shape (rows, 2^qubits)."""
    circuit = feature_map(kind, rows.shape[1])
    circuit.save_statevector(label="state")
    return _run(circuit, rows, 0)


def states(kind: FeatureMap, rows: np.ndarray, error: float = 0) -> np.ndarray:
    """The density matrix of each row, as a flat vector. Two such vectors multiplied give the likeness."""
    if error:
        circuit = feature_map(kind, rows.shape[1])
        circuit.save_density_matrix(label="state")
        found = _run(circuit, rows, error)
    else:
        pure = pure_states(kind, rows)
        found = np.einsum("ni,nj->nij", pure, pure.conj())
    return found.reshape(len(rows), -1)


def _run(circuit: QuantumCircuit, rows: np.ndarray, error: float) -> np.ndarray:
    result = simulator(error).run(circuit, parameter_binds=bindings(circuit, rows)).result()
    return np.array([np.asarray(result.data(i)["state"]) for i in range(len(rows))])


def likeness(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    return np.clip((a @ b.conj().T).real, 0, 1)


def measured(exact: np.ndarray, random: np.random.Generator, same_rows: bool = False) -> np.ndarray:
    """What a real experiment would see: the share of SHOTS runs in which all qubits were 0."""
    share = random.binomial(SHOTS, exact) / SHOTS
    if same_rows:  # each pair is measured once, and a row is always like itself
        share = np.triu(share, 1)
        share = share + share.T + np.eye(len(share))
    return share
