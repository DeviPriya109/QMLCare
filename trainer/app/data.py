"""Reads a CSV file and turns its columns into numbers."""

from io import StringIO

import numpy as np
import pandas as pd
from pandas.api.types import is_bool_dtype, is_numeric_dtype
from sklearn.compose import ColumnTransformer
from sklearn.decomposition import PCA
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

from .models import Column, Profile, Settings

MAX_ROWS, MAX_COLUMNS = 5000, 60
MAX_CLASSES = 4
MAX_CATEGORIES = 20
MIN_PER_CLASS = 10  # so that each of the 5 folds has some rows of every class


class BadData(Exception):
    """The message is shown to the user."""


def read(csv: str) -> pd.DataFrame:
    try:
        table = pd.read_csv(StringIO(csv), skipinitialspace=True)
    except (ValueError, pd.errors.ParserError) as e:
        raise BadData("The file could not be read as CSV. The first line must hold the column names.") from e
    if len(table) > MAX_ROWS or len(table.columns) > MAX_COLUMNS:
        raise BadData(f"A dataset can have up to {MAX_ROWS:,} rows and {MAX_COLUMNS} columns.")
    table.columns = [str(c).strip()[:100] for c in table.columns]
    if table.columns.has_duplicates:
        raise BadData("Two columns have the same name.")
    return table


def kind_of(column: pd.Series) -> str:
    if is_numeric_dtype(column) and not is_bool_dtype(column):
        return "number"
    return "category" if column.nunique() <= MAX_CATEGORIES else "text"


def inspect(csv: str) -> Profile:
    table = read(csv)
    if len(table) < 60 or len(table.columns) < 3:
        raise BadData("A dataset needs at least 60 rows, 2 feature columns and 1 class column.")
    columns = [Column(name=name, kind=kind_of(values), distinct=values.nunique(), missing=int(values.isna().sum()),
                      examples=[str(v)[:40] for v in values.dropna().unique()[:3]]) for name, values in table.items()]
    targets = [c.name for c in columns if _is_target(table[c.name])]
    if not targets:
        raise BadData(f"No column can be predicted. One column needs 2 to {MAX_CLASSES} different values, "
                      f"each in at least {MIN_PER_CLASS} rows.")
    named = [t for t in targets if t.lower() in ("target", "class", "label", "diagnosis", "outcome", "y")]
    return Profile(rows=len(table), columns=columns, targets=targets, suggested_target=(named or targets[-1:])[0])


def _is_target(column: pd.Series) -> bool:
    counts = column.value_counts()
    return 2 <= len(counts) <= MAX_CLASSES and counts.min() >= MIN_PER_CLASS


def select(csv: str, settings: Settings) -> tuple[pd.DataFrame, np.ndarray, list[str]]:
    """The feature columns, the class number of each row, and the class names."""
    table = read(csv)
    if settings.target not in table.columns:
        raise BadData("The column to predict does not exist.")
    table = table.dropna(subset=[settings.target])
    if not _is_target(table[settings.target]):
        raise BadData(f"The column to predict needs 2 to {MAX_CLASSES} classes with at least {MIN_PER_CLASS} rows each.")
    classes, labels = np.unique(table[settings.target].astype(str), return_inverse=True)
    features = table.drop(columns=[settings.target, *settings.ignored], errors="ignore")
    features = features[[name for name in features if kind_of(features[name]) != "text" and features[name].nunique() > 1]]

    if len(table) > settings.rows:
        # Quantum simulation is slow, so all models share one smaller sample with the same mix of classes.
        keep, _ = train_test_split(np.arange(len(table)), train_size=settings.rows, stratify=labels, random_state=0)
        features, labels = features.iloc[np.sort(keep)], labels[np.sort(keep)]
        if np.bincount(labels, minlength=len(classes)).min() < MIN_PER_CLASS:
            raise BadData("One class is too rare in the sample. Use more rows.")
    if len(classes) > settings.qubits:
        raise BadData(f"The variational classifier reads one qubit for each class. Use at least {len(classes)} qubits.")
    if _count_numbers(features) < settings.qubits:
        raise BadData("There are fewer usable feature columns than qubits. Use fewer qubits or keep more columns.")
    return features.reset_index(drop=True), labels, [str(c) for c in classes]


def _count_numbers(features: pd.DataFrame) -> int:
    return sum(1 if kind_of(f) == "number" else f.nunique() for _, f in features.items())


def preprocessing(features: pd.DataFrame, components: int | None) -> Pipeline:
    """Fills gaps, turns categories into 0/1 columns and brings everything to the same scale.

    With `components`, PCA then squeezes all columns into that many numbers: one for each qubit.
    Always fit this on training rows only, or information about the test rows leaks into the model.
    """
    numbers = [name for name in features if kind_of(features[name]) == "number"]
    categories = [name for name in features if name not in numbers]
    steps = [
        ("columns", ColumnTransformer([
            ("numbers", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), numbers),
            ("categories", make_pipeline(_as_text(), OneHotEncoder(handle_unknown="ignore", sparse_output=False)), categories),
        ])),
    ]
    if components:
        steps += [("pca", PCA(components, random_state=0)), ("scale", StandardScaler())]
    return Pipeline(steps)


def _as_text():
    """Categories can be text or true/false; missing ones become a category of their own."""
    return FunctionTransformer(lambda table: table.astype(object).where(table.notna(), "missing").astype(str),
                               feature_names_out="one-to-one")
