"""Trains and compares the classifiers.

Every number comes from 5-fold cross-validation: the rows are split into 5 parts, and each part is predicted by a
model that was trained on the other 4. All classifiers get the same parts and, except for SVM_ALL, the same features.
Settings of the models are chosen inside the training rows, so the test rows never influence them.
"""

from collections.abc import Callable, Iterator
from dataclasses import dataclass
from time import perf_counter

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.svm import SVC

from .data import preprocessing, select
from .models import Classifier, Curve, FeatureMap, ModelResult, Score, Settings
from .quantum_kernel import likeness, measured, states
from .vqc import Vqc

FOLDS = 5
STRENGTHS = [0.1, 1, 10, 100]  # C of both SVMs
SCALES = [0.25, 0.5, 1.0]  # how far one standard deviation turns a qubit
WIDTHS = [0.25, 1, 4]  # gamma of the classical SVM, times 1 / (number of features)
NOISE_LEVELS = [0, 0.005, 0.01, 0.02, 0.05, 0.1]

Predict = Callable[..., np.ndarray]  # rows in, class numbers out; quantum models also accept `error`


@dataclass
class Fold:
    train: np.ndarray
    test: np.ndarray
    train_labels: np.ndarray
    test_labels: np.ndarray


@dataclass
class Trained:
    predict: Predict
    chosen: str


# --- the classifiers

def fit(classifier: Classifier, rows: np.ndarray, labels: np.ndarray, settings: Settings) -> Trained:
    match classifier:
        case Classifier.LOGISTIC:
            return _search(LogisticRegression(max_iter=2000), {"C": STRENGTHS}, rows, labels)
        case Classifier.FOREST:
            return Trained(RandomForestClassifier(200, random_state=0).fit(rows, labels).predict, "200 trees")
        case Classifier.SVM | Classifier.SVM_ALL:
            widths = [w / rows.shape[1] for w in WIDTHS]
            return _search(SVC(), {"C": STRENGTHS, "gamma": widths}, rows, labels)
        case Classifier.QUANTUM_KERNEL:
            return fit_quantum_kernel(rows, labels, settings.feature_map)
        case Classifier.VQC:
            return fit_vqc(rows, labels, settings)


def _search(model, grid: dict, rows: np.ndarray, labels: np.ndarray) -> Trained:
    search = GridSearchCV(model, grid, cv=_inner_folds(labels)).fit(rows, labels)
    return Trained(search.predict, ", ".join(f"{name} {value:.3g}" for name, value in search.best_params_.items()))


def _inner_folds(labels: np.ndarray) -> StratifiedKFold:
    rarest = np.bincount(labels)[np.unique(labels)].min()
    return StratifiedKFold(max(2, min(3, rarest)), shuffle=True, random_state=0)


def fit_quantum_kernel(rows: np.ndarray, labels: np.ndarray, kind: FeatureMap) -> Trained:
    random = np.random.default_rng(0)
    options = []
    for scale in SCALES:
        encoded = states(kind, scale * rows)
        table = measured(likeness(encoded, encoded), random, same_rows=True)
        search = GridSearchCV(SVC(kernel="precomputed"), {"C": STRENGTHS}, cv=_inner_folds(labels)).fit(table, labels)
        options.append((search.best_score_, scale, search.best_params_["C"]))
    _, scale, strength = max(options, key=lambda option: option[0])

    def predict(new_rows: np.ndarray, error: float = 0) -> np.ndarray:
        shots = np.random.default_rng(1)
        known, new = states(kind, scale * rows, error), states(kind, scale * new_rows, error)
        svm = SVC(kernel="precomputed", C=strength).fit(measured(likeness(known, known), shots, same_rows=True), labels)
        return svm.predict(measured(likeness(new, known), shots))

    return Trained(predict, f"scale {scale:g}, C {strength:g}")


def fit_vqc(rows: np.ndarray, labels: np.ndarray, settings: Settings) -> Trained:
    def train(scale: float, on: np.ndarray, answers: np.ndarray) -> Vqc:
        return Vqc(settings.feature_map, rows.shape[1], settings.layers, labels.max() + 1).fit(scale * on, answers)

    # Training is slow, so the scale is chosen with a single split instead of three.
    a, b = next(StratifiedKFold(4, shuffle=True, random_state=0).split(rows, labels))
    scale = max(SCALES, key=lambda s: np.mean(train(s, rows[a], labels[a]).predict(s * rows[b]) == labels[b]))
    model = train(scale, rows, labels)
    return Trained(lambda new_rows, error=0: model.predict(scale * new_rows, error), f"scale {scale:g}")


# --- the comparisons

def folds(features: pd.DataFrame, labels: np.ndarray, components: int | None) -> Iterator[Fold]:
    for train, test in StratifiedKFold(FOLDS, shuffle=True, random_state=0).split(features, labels):
        prepare = preprocessing(features, components)
        train_rows = prepare.fit_transform(features.iloc[train])
        yield Fold(train_rows, prepare.transform(features.iloc[test]), labels[train], labels[test])


def evaluate(csv: str, settings: Settings, classifier: Classifier) -> ModelResult:
    features, labels, classes = select(csv, settings)
    started = perf_counter()
    scores, chosen, confusion = [], [], np.zeros((len(classes), len(classes)), dtype=int)
    for fold in folds(features, labels, None if classifier == Classifier.SVM_ALL else settings.qubits):
        model = fit(classifier, fold.train, fold.train_labels, settings)
        guesses = model.predict(fold.test)
        # "macro": every class counts the same, however many rows it has.
        precision, recall, f1, _ = precision_recall_fscore_support(fold.test_labels, guesses, average="macro", zero_division=0)
        scores.append((accuracy_score(fold.test_labels, guesses), precision, recall, f1))
        confusion += confusion_matrix(fold.test_labels, guesses, labels=range(len(classes)))
        chosen.append(model.chosen)
    accuracy, precision, recall, f1 = (score(column) for column in zip(*scores, strict=True))
    return ModelResult(accuracy=accuracy, precision=precision, recall=recall, f1=f1, classes=classes,
                       confusion=confusion.tolist(), chosen=chosen, seconds=perf_counter() - started)


def compare_sizes(csv: str, settings: Settings) -> Curve:
    """How accuracy grows with the number of training rows. The test rows stay the same."""
    features, labels, _ = select(csv, settings)
    most = min(len(train) for train, _ in StratifiedKFold(FOLDS).split(features, labels))
    sizes = [n for n in (30, 60, 120) if n < 0.8 * most] + [most]
    models = [c for c in Classifier if c != Classifier.SVM_ALL]
    found = {c: [[] for _ in sizes] for c in models}
    for fold in folds(features, labels, settings.qubits):
        for i, size in enumerate(sizes):
            part = np.arange(len(fold.train))
            if size < len(part):
                part, _ = train_test_split(part, train_size=size, stratify=fold.train_labels, random_state=0)
            for classifier in models:
                model = fit(classifier, fold.train[part], fold.train_labels[part], settings)
                found[classifier][i].append(accuracy_score(fold.test_labels, model.predict(fold.test)))
    return Curve(x=sizes, accuracy={c: [score(values) for values in rows] for c, rows in found.items()})


def compare_noise(csv: str, settings: Settings) -> Curve:
    """How the quantum models suffer from gate errors.

    Both are tuned without noise. Then the kernel is measured again with noise, for training and test rows, and the
    trained variational circuit predicts with noise.
    """
    features, labels, _ = select(csv, settings)
    found = {c: [[] for _ in NOISE_LEVELS] for c in (Classifier.QUANTUM_KERNEL, Classifier.VQC)}
    for fold in folds(features, labels, settings.qubits):
        for classifier, rows in found.items():
            model = fit(classifier, fold.train, fold.train_labels, settings)
            for i, error in enumerate(NOISE_LEVELS):
                rows[i].append(accuracy_score(fold.test_labels, model.predict(fold.test, error=error)))
    return Curve(x=NOISE_LEVELS, accuracy={c: [score(values) for values in rows] for c, rows in found.items()})


def score(values) -> Score:
    return Score(mean=float(np.mean(values)), std=float(np.std(values)))
