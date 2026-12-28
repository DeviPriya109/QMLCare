import numpy as np
import pytest
from qiskit.quantum_info import Operator, Statevector

from app import circuits, quantum_kernel, vqc
from app.circuits import SHOTS, simulator
from app.models import FeatureMap

KINDS = list(FeatureMap)
ROWS = np.random.default_rng(0).normal(0, 0.7, (6, 3))


@pytest.mark.parametrize("kind", KINDS)
@pytest.mark.parametrize("error", [0, 0.05])
def test_shortcut_equals_the_real_kernel_circuit(kind, error):
    """The chance of measuring only zeros, from running the whole circuit for one pair of rows."""
    x, y = ROWS[0], ROWS[1]
    circuit = circuits.kernel_circuit(kind, 3)
    circuit = circuit.assign_parameters({p: (x if p.name[0] == "x" else y)[p.index] for p in circuit.parameters})
    circuit.save_probabilities()
    chance = simulator(error).run(circuit).result().data()["probabilities"][0]
    states = quantum_kernel.states(kind, ROWS[:2], error)
    assert quantum_kernel.likeness(states, states)[0, 1] == pytest.approx(chance, abs=1e-9)


@pytest.mark.parametrize("kind", KINDS)
def test_likeness_is_a_kernel(kind):
    states = quantum_kernel.states(kind, ROWS)
    table = quantum_kernel.likeness(states, states)
    assert np.diag(table) == pytest.approx(1)
    assert table == pytest.approx(table.T)
    assert np.linalg.eigvalsh(table).min() > -1e-9


def test_measured_likeness_is_close_and_symmetric():
    states = quantum_kernel.states(FeatureMap.ZZ, ROWS)
    exact = quantum_kernel.likeness(states, states)
    seen = quantum_kernel.measured(exact, np.random.default_rng(0), same_rows=True)
    assert (seen == seen.T).all()
    assert np.abs(seen - exact).max() < 5 * 0.5 / np.sqrt(SHOTS)


@pytest.mark.parametrize(("qubits", "layers"), [(2, 1), (3, 2), (4, 3)])
def test_fast_matrices_equal_qiskit(qubits, layers):
    angles = np.random.default_rng(1).uniform(-3, 3, circuits.angle_count(qubits, layers))
    expected = Operator(circuits.trained_layers(qubits, layers).assign_parameters(angles)).data
    assert vqc.unitaries(qubits, layers, angles[None])[0] == pytest.approx(expected)


def test_quarter_turn_rule_gives_the_real_slope():
    model = vqc.Vqc(FeatureMap.ZZ, 3, 1, 2)
    states = quantum_kernel.pure_states(FeatureMap.ZZ, ROWS)
    for i in range(len(model.angles)):
        def z(change, i=i):
            return model.averages(states, (model.angles + change * np.eye(len(model.angles))[i])[None])[0]
        rule = (z(np.pi / 2) - z(-np.pi / 2)) / 2
        assert rule == pytest.approx((z(1e-5) - z(-1e-5)) / 2e-5, abs=1e-6)


def test_vqc_learns_and_predictions_match_exact_scores():
    random = np.random.default_rng(3)
    labels = np.repeat([0, 1, 2], 20)
    rows = random.normal(0, 0.2, (60, 3)) + np.eye(3)[labels] * 1.5
    model = vqc.Vqc(FeatureMap.ANGLE, 3, 1, 3).fit(rows, labels)
    assert np.mean(model.predict(rows) == labels) > 0.9
    z = model.averages(quantum_kernel.pure_states(FeatureMap.ANGLE, rows), model.angles[None])[0]
    exact = np.argmax(model.weight * z + model.bias, axis=1)
    assert np.mean(model.predict(rows) == exact) > 0.95  # they only differ where two scores are very close


def test_noise_makes_all_rows_look_alike():
    apart = np.array([[-1.5, 1.5, -1.5], [1.5, -1.5, 1.5]])
    spread = []
    for error in (0, 0.1, 0.5):
        states = quantum_kernel.states(FeatureMap.ZZ, apart, error)
        table = quantum_kernel.likeness(states, states)
        spread.append(table[0, 0] - table[0, 1])
    assert spread[0] > spread[1] > spread[2]


def test_description_matches_the_circuits():
    info = circuits.describe(FeatureMap.ZZ, 4, 2)
    assert info.vqc.size.trained_angles == sum(g.name in ("ry", "rz") and g.part == "trained" for g in info.vqc.gates) == 20
    assert info.kernel.size.trained_angles == 0
    # 2 repeats * 3 neighbours * 2 CX = 12, and twice that for encoding and un-encoding. Where both halves meet, two CX
    # cancel out, which Qiskit notices.
    assert info.kernel.size.two_qubit_gates == 24 - 2
    assert info.vqc.size.two_qubit_gates == 12 + 2 * 3
    assert [s.qubits for s in info.vqc.scaling] == list(range(2, 9))


def test_first_qubit_is_the_lowest_bit():
    state = Statevector(circuits.feature_map(FeatureMap.ANGLE, 2).assign_parameters([np.pi, 0])).probabilities()
    assert state[1] == pytest.approx(1)
