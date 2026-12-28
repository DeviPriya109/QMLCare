"""The training service. It keeps nothing: data comes in, results go out."""

import pandas as pd
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sklearn.datasets import load_breast_cancer, load_wine, make_moons

from . import circuits, data, experiment
from .models import Circuits, Classifier, Curve, Experiment, ModelResult, Profile, Settings

app = FastAPI(title="QMLCare trainer")


@app.exception_handler(data.BadData)
def explain(_: Request, error: data.BadData) -> JSONResponse:
    return JSONResponse({"detail": str(error)}, status_code=422)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


class Csv(BaseModel):
    csv: str


@app.post("/inspect")
def inspect(body: Csv) -> Profile:
    return data.inspect(body.csv)


@app.post("/check", status_code=204)
def check(body: Experiment) -> None:
    """Finds problems with the settings before a long run starts."""
    data.select(body.csv, body.settings)


@app.post("/models/{classifier}")
def evaluate(classifier: Classifier, body: Experiment) -> ModelResult:
    return experiment.evaluate(body.csv, body.settings, classifier)


@app.post("/sizes")
def sizes(body: Experiment) -> Curve:
    return experiment.compare_sizes(body.csv, body.settings)


@app.post("/noise")
def noise(body: Experiment) -> Curve:
    return experiment.compare_noise(body.csv, body.settings)


@app.post("/circuits")
def circuit(settings: Settings) -> Circuits:
    return circuits.describe(settings.feature_map, settings.qubits, settings.layers)


@app.get("/examples/{name}")
def example(name: str) -> Response:
    match name:
        case "breast-cancer" | "wine":
            source = load_breast_cancer(as_frame=True) if name == "breast-cancer" else load_wine(as_frame=True)
            table = source.data.assign(**{"class": source.target.map(lambda i: str(source.target_names[i]))})
        case "moons":
            points, labels = make_moons(300, noise=0.2, random_state=0)
            table = pd.DataFrame(points.round(4), columns=["x", "y"])
            table["class"] = ["upper" if v == 0 else "lower" for v in labels]
        case _:
            raise HTTPException(404, "There is no such example.")
    return Response(table.to_csv(index=False), media_type="text/csv")
