"""How much does the quantum kernel suffer from a limited number of measurements?

Runs the same cross-validation with different numbers of shots. Used for docs/QUANTUM.md. Takes about a minute.
"""

import os

os.environ["OMP_NUM_THREADS"] = "1"

from concurrent.futures import ProcessPoolExecutor  # noqa: E402
from itertools import product  # noqa: E402

from app import experiment, quantum_kernel  # noqa: E402
from app.main import example  # noqa: E402
from app.models import Classifier, FeatureMap, Settings  # noqa: E402

DATASETS = {"breast-cancer": 4, "wine": 4, "moons": 2}  # name: qubits
SHOTS = [256, 1024, 8192, None]  # None: exact values, which only a simulator can give


def run(case: tuple) -> str:
    name, kind, shots = case
    if shots:
        quantum_kernel.SHOTS = shots
    else:
        experiment.measured = lambda exact, random, same_rows=False: exact
    settings = Settings(target="class", qubits=DATASETS[name], feature_map=kind)
    accuracy = experiment.evaluate(example(name).body.decode(), settings, Classifier.QUANTUM_KERNEL).accuracy
    return f"{name:14} {kind:6} shots {shots or 'exact':>6}: {accuracy.mean:.3f} ± {accuracy.std:.3f}"


if __name__ == "__main__":
    # A new process for each case, because run() changes settings of the module.
    with ProcessPoolExecutor(4, max_tasks_per_child=1) as pool:
        for line in pool.map(run, product(DATASETS, FeatureMap, SHOTS)):
            print(line, flush=True)
