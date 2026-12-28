"""The quantum circuits, written in Qiskit, and the noise model.

Bits of a circuit: only H, RY, RZ and CX gates are used, so that the noise model can treat each of them.
"""

from functools import cache

import numpy as np
from qiskit import QuantumCircuit, transpile
from qiskit.circuit import ParameterVector
from qiskit_aer import AerSimulator
from qiskit_aer.noise import NoiseModel, depolarizing_error

from .models import CircuitInfo, Circuits, CircuitSize, FeatureMap, Gate

SHOTS = 1024  # how often each circuit is measured
ZZ_REPEATS = 2
HARDWARE_GATES = ["rz", "sx", "x", "cx"]  # what IBM-style quantum computers can do directly


def feature_map(kind: FeatureMap, qubits: int) -> QuantumCircuit:
    """Turns the features of one row into a quantum state. Feature i sits on qubit i."""
    x = ParameterVector("x", qubits)
    circuit = QuantumCircuit(qubits)
    if kind == FeatureMap.ANGLE:
        for q in range(qubits):
            circuit.ry(x[q], q)
        return circuit
    for _ in range(ZZ_REPEATS):
        circuit.h(range(qubits))
        for q in range(qubits):
            circuit.rz(x[q], q)
        for q in range(qubits - 1):
            # Together these three gates are RZZ: they turn the phase by the product of two features.
            circuit.cx(q, q + 1)
            circuit.rz(x[q] * x[q + 1], q + 1)
            circuit.cx(q, q + 1)
    return circuit


def trained_layers(qubits: int, layers: int) -> QuantumCircuit:
    """Rotations whose angles are learned. The CX gates let the qubits influence each other."""
    angles = iter(ParameterVector("t", angle_count(qubits, layers)))
    circuit = QuantumCircuit(qubits)
    for _ in range(layers):
        for q in range(qubits):
            circuit.ry(next(angles), q)
        for q in range(qubits):
            circuit.rz(next(angles), q)
        for q in range(qubits - 1):
            circuit.cx(q, q + 1)
    for q in range(qubits):
        circuit.ry(next(angles), q)
    return circuit


def angle_count(qubits: int, layers: int) -> int:
    return qubits * (2 * layers + 1)


def kernel_circuit(kind: FeatureMap, qubits: int) -> QuantumCircuit:
    """Encodes row x, then un-encodes row y. If both rows are alike, all qubits return to 0."""
    encode = feature_map(kind, qubits)
    other = encode.assign_parameters(ParameterVector("y", qubits))
    return encode.compose(other.inverse())


@cache
def simulator(error: float) -> AerSimulator:
    """`error` is the chance that a CX gate goes wrong. Gates on one qubit are ten times better. RZ is free of
    errors, because real machines only change a clock for it."""
    if error == 0:
        return AerSimulator(method="statevector", seed_simulator=0)
    noise = NoiseModel()
    noise.add_all_qubit_quantum_error(depolarizing_error(error, 2), ["cx"])
    noise.add_all_qubit_quantum_error(depolarizing_error(error / 10, 1), ["h", "ry"])
    return AerSimulator(method="density_matrix", noise_model=noise, seed_simulator=0)


def bindings(circuit: QuantumCircuit, rows: np.ndarray) -> list[dict]:
    """The features of every row, in the form in which Aer runs one circuit for many rows."""
    data = sorted((p for p in circuit.parameters if p.name.startswith("x")), key=lambda p: p.index)
    return [{p: rows[:, i].tolist() for i, p in enumerate(data)}]


# --- information for the page

def describe(kind: FeatureMap, qubits: int, layers: int) -> Circuits:
    def vqc(n: int) -> QuantumCircuit:
        return feature_map(kind, n).compose(trained_layers(n, layers))

    return Circuits(
        kernel=_info(lambda n: kernel_circuit(kind, n), qubits, lambda n: 0),
        vqc=_info(vqc, qubits, lambda n: angle_count(n, layers)))


def _info(build, qubits: int, trained) -> CircuitInfo:
    def size(n: int) -> CircuitSize:
        circuit = build(n)
        # Counted after translation into hardware gates, with every qubit connected to every other.
        native = transpile(circuit, basis_gates=HARDWARE_GATES, optimization_level=1, seed_transpiler=0)
        return CircuitSize(qubits=n, depth=native.depth(), two_qubit_gates=native.count_ops().get("cx", 0),
                           gates=native.size(), trained_angles=trained(n))

    return CircuitInfo(gates=_drawing(build(qubits)), size=size(qubits), scaling=[size(n) for n in range(2, 9)])


def _drawing(circuit: QuantumCircuit) -> list[Gate]:
    """Gives every gate a column, so that gates do not overlap in the picture."""
    next_free = [0] * circuit.num_qubits
    gates = []
    for instruction in circuit.data:
        qubits = [circuit.find_bit(q).index for q in instruction.qubits]
        column = max(next_free[q] for q in qubits)
        for q in qubits:
            next_free[q] = column + 1
        angle = instruction.operation.params[0] if instruction.operation.params else None
        label = str(angle) if angle is not None else None
        gates.append(Gate(name=instruction.operation.name, qubits=qubits, label=label,
                          part="trained" if label and "t[" in label else "data", column=column))
    first_trained = next((i for i, g in enumerate(gates) if g.part == "trained"), len(gates))
    for gate in gates[first_trained:]:
        gate.part = "trained"  # the CX gates between the learned rotations
    return gates
