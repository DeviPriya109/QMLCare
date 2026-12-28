"""What goes in and out of the trainer."""

from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class Model(BaseModel):
    """JSON uses camelCase, like the Java service and the web page: feature_map is featureMap."""
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True, validate_by_alias=True)


class FeatureMap(StrEnum):
    ANGLE = "ANGLE"  # one rotation for each feature, no entanglement
    ZZ = "ZZ"  # also encodes products of neighbouring features, with entanglement


class Classifier(StrEnum):
    LOGISTIC = "LOGISTIC"
    FOREST = "FOREST"
    SVM = "SVM"
    SVM_ALL = "SVM_ALL"  # the same SVM, but it may use all columns
    QUANTUM_KERNEL = "QUANTUM_KERNEL"
    VQC = "VQC"


class Settings(Model):
    target: str
    ignored: list[str] = []
    rows: int = Field(default=200, ge=60, le=300)
    qubits: int = Field(default=4, ge=2, le=5)
    layers: int = Field(default=2, ge=1, le=3)
    feature_map: FeatureMap = FeatureMap.ZZ


class Experiment(Model):
    csv: str
    settings: Settings


# --- inspecting a dataset

class Column(Model):
    name: str
    kind: str  # "number", "category" or "text" (too many different values to use)
    distinct: int
    missing: int
    examples: list[str]


class Profile(Model):
    rows: int
    columns: list[Column]
    targets: list[str]  # columns with 2 to 4 classes
    suggested_target: str


# --- results

class Score(Model):
    mean: float
    std: float  # spread between the 5 folds


class ModelResult(Model):
    accuracy: Score
    precision: Score
    recall: Score
    f1: Score
    classes: list[str]
    confusion: list[list[int]]  # rows are the true classes; every row of the data is counted once
    chosen: list[str]  # settings picked in each fold
    seconds: float


class Curve(Model):
    """One line for each classifier."""
    x: list[float]
    accuracy: dict[Classifier, list[Score]]


class Gate(Model):
    name: str
    qubits: list[int]
    label: str | None  # what sets the angle
    part: str  # "data" or "trained"
    column: int


class CircuitSize(Model):
    qubits: int
    depth: int
    two_qubit_gates: int
    gates: int
    trained_angles: int


class CircuitInfo(Model):
    gates: list[Gate]
    size: CircuitSize
    scaling: list[CircuitSize]  # the same circuit with other numbers of qubits


class Circuits(Model):
    kernel: CircuitInfo
    vqc: CircuitInfo
