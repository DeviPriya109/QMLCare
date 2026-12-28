import numpy as np
import pandas as pd
import pytest

from app import data
from app.models import Settings


def table(rows: int = 100, **columns) -> pd.DataFrame:
    random = np.random.default_rng(0)
    base = {"age": random.normal(50, 10, rows), "weight": random.normal(70, 9, rows), "sick": ["yes", "no"] * (rows // 2)}
    return pd.DataFrame(base | columns)


def csv(**columns) -> str:
    return table(**columns).to_csv(index=False)


def test_inspect_recognises_columns():
    words = csv(city=["Pune", "Delhi"] * 50, note=[f"note {i}" for i in range(100)], gap=[None, 1.5] * 50)
    profile = data.inspect(words)
    assert {c.name: c.kind for c in profile.columns} == {
        "age": "number", "weight": "number", "sick": "category", "city": "category", "note": "text", "gap": "number"}
    assert next(c for c in profile.columns if c.name == "gap").missing == 50
    assert set(profile.targets) == {"sick", "city"}


@pytest.mark.parametrize(("text", "message"), [
    ("", "could not be read"),
    ("a,b,c\n1,2,x\n", "at least 60 rows"),
    (table().drop(columns="sick").assign(id=range(100)).to_csv(index=False), "No column can be predicted"),
    ("a,a ,b\n" + "1,2,3\n" * 70, "same name"),
])
def test_unusable_files_are_explained(text, message):
    with pytest.raises(data.BadData, match=message):
        data.inspect(text)


def test_select_samples_rows_with_the_same_mix():
    big = pd.concat([table()] * 5).assign(sick=["yes"] * 100 + ["no"] * 400).to_csv(index=False)
    features, labels, classes = data.select(big, Settings(target="sick", qubits=2, rows=100))
    assert (len(features), classes) == (100, ["no", "yes"])
    assert np.bincount(labels).tolist() == [80, 20]


@pytest.mark.parametrize(("changes", "message"), [
    ({"target": "nope"}, "does not exist"),
    ({"target": "age"}, "2 to 4 classes"),
    ({"qubits": 3}, "fewer usable feature columns"),
    ({"ignored": ["age"]}, "fewer usable feature columns"),
])
def test_impossible_settings_are_explained(changes, message):
    with pytest.raises(data.BadData, match=message):
        data.select(csv(), Settings(**{"target": "sick", "qubits": 2} | changes))


def test_preprocessing_handles_gaps_and_new_categories():
    train = pd.DataFrame({"n": [1.0, None, 3.0, 5.0], "c": ["a", "b", None, "a"], "flag": [True, False, True, True]})
    test = pd.DataFrame({"n": [None], "c": ["new"], "flag": [False]})
    prepare = data.preprocessing(train, None)
    assert not np.isnan(prepare.fit_transform(train)).any()
    assert prepare.transform(test).shape == (1, 6)  # n, 3 values of c, 2 values of flag
    assert np.isfinite(data.preprocessing(train, 2).fit_transform(train)).all()
