import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import experiment
from app.main import app
from app.models import Classifier, Settings

client = TestClient(app)
MOONS = client.get("/examples/moons").text
SETTINGS = {"target": "class", "qubits": 2, "rows": 60, "layers": 1}


@pytest.mark.parametrize("classifier", list(Classifier))
def test_every_classifier_beats_guessing(classifier):
    result = client.post(f"/models/{classifier}", json={"csv": MOONS, "settings": SETTINGS}).json()
    assert result["accuracy"]["mean"] > 0.7
    assert np.sum(result["confusion"]) == 60  # every row is predicted once
    assert len(result["chosen"]) == 5
    assert np.trace(result["confusion"]) / 60 == pytest.approx(result["accuracy"]["mean"], abs=1e-9)


def test_same_run_gives_the_same_numbers():
    first, second = (experiment.evaluate(MOONS, Settings(**SETTINGS), Classifier.QUANTUM_KERNEL) for _ in range(2))
    assert first.model_dump(exclude={"seconds"}) == second.model_dump(exclude={"seconds"})


def test_random_labels_cannot_be_learned():
    """If test rows leaked into the training, this would score far above one half."""
    random = np.random.default_rng(0)
    table = pd.DataFrame(random.normal(size=(200, 3)), columns=["x", "y", "z"])
    csv = table.assign(**{"class": random.permutation(["a", "b"] * 100)}).to_csv(index=False)
    for classifier in (Classifier.SVM, Classifier.QUANTUM_KERNEL):
        assert 0.35 < experiment.evaluate(csv, Settings(target="class", qubits=2), classifier).accuracy.mean < 0.65


def test_curves():
    sizes = client.post("/sizes", json={"csv": MOONS, "settings": SETTINGS}).json()
    assert sizes["x"] == [30, 48]
    assert set(sizes["accuracy"]) == {"LOGISTIC", "FOREST", "SVM", "QUANTUM_KERNEL", "VQC"}
    noise = client.post("/noise", json={"csv": MOONS, "settings": SETTINGS}).json()
    assert all(len(line) == len(noise["x"]) for line in noise["accuracy"].values())


def test_examples_and_checks():
    for name, classes in (("breast-cancer", 2), ("wine", 3), ("moons", 2)):
        csv = client.get(f"/examples/{name}").text
        profile = client.post("/inspect", json={"csv": csv}).json()
        assert profile["suggestedTarget"] == "class"
        assert next(c for c in profile["columns"] if c["name"] == "class")["distinct"] == classes
        assert client.post("/check", json={"csv": csv, "settings": {"target": "class", "qubits": classes}}).status_code == 204
    assert client.get("/examples/other").status_code == 404
    bad = client.post("/check", json={"csv": MOONS, "settings": SETTINGS | {"target": "x"}})
    assert (bad.status_code, "2 to 4 classes" in bad.json()["detail"]) == (422, True)
    assert client.post("/check", json={"csv": MOONS, "settings": SETTINGS | {"qubits": 9}}).status_code == 422
