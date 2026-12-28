# QMLCare

**A hybrid quantum-classical machine learning research platform.** Upload a table, and QMLCare trains four classical and two quantum classifiers on the same rows, tests them in the same way and writes a report you can check.

![Report for the breast cancer example](docs/screenshots/report.jpg)

## Why

Quantum machine learning is often compared unfairly: one lucky split of the data, a classical model nobody tuned, or no word about noise. QMLCare answers a simple question properly: **does a quantum model help with this dataset?** For all three examples below, the honest answer is no, and the report says so.

## Features

- **Upload a CSV file** or start with an example (breast cancer, wine, two moons)
- **Preprocessing:** finds column types, fills gaps, turns categories into numbers, scales, and squeezes the columns into one number for each qubit (PCA)
- **Classical models:** logistic regression, random forest, SVM, and an SVM that may use all columns
- **Quantum models:** quantum kernel classifier and variational quantum classifier, both written in Qiskit
- **Fair scores:** accuracy, precision, recall and F1 from 5-fold cross-validation, with their spread and a confusion matrix
- **Circuit view:** every gate drawn and explained, with qubits, depth and two-qubit gates, and how they grow
- **Sensitivity:** accuracy with less training data and with noisier quantum hardware
- **Report** to print or save as PDF, and scores as CSV

## What the examples show

F1 in percent, average ± spread over 5 test parts, with ZZ encoding, 2 layers, up to 200 rows:

| Model | Breast cancer (4 qubits) | Wine (4 qubits) | Two moons (2 qubits) |
|---|---:|---:|---:|
| Logistic regression | 95.1 ± 2.7 | 96.8 ± 2.0 | 85.0 ± 5.5 |
| Random forest | 95.1 ± 3.2 | 96.2 ± 2.2 | 97.0 ± 1.9 |
| SVM | 93.5 ± 4.4 | 97.8 ± 2.0 | 98.5 ± 2.0 |
| SVM, all columns | 95.1 ± 2.1 | 98.3 ± 1.4 | 99.0 ± 1.2 |
| **Quantum kernel** | 89.7 ± 2.0 | 96.2 ± 2.7 | 91.5 ± 2.0 |
| **Variational classifier** | 94.5 ± 3.8 | 96.2 ± 2.8 | 92.5 ± 2.8 |

- **No quantum model wins anywhere.** On breast cancer and wine the variational classifier is within the spread of the best classical model, so there is no clear winner.
- On two moons the SVM is clearly ahead.
- The quantum kernel loses part of its accuracy because it is *measured*: 1,024 runs per value give only an estimate. [docs/QUANTUM.md](docs/QUANTUM.md) shows this effect.

![Accuracy with less data and with noisier hardware](docs/screenshots/curves.jpg)

## Architecture

```mermaid
flowchart TD
    B["React<br/>upload, settings, report"] -->|"/api"| N["nginx<br/>serves the pages"]
    N --> J["Java Spring Boot<br/>accounts, datasets, job queue"]
    J <--> D[("PostgreSQL<br/>users, datasets,<br/>experiments, results")]
    J -->|"CSV and settings"| P["Python FastAPI trainer<br/>keeps no data"]
    P --> C["scikit-learn<br/>classical models"]
    P --> Q["Qiskit Aer<br/>quantum models"]
```

- **React** shows the forms and the report.
- **Spring Boot** is the only part that knows users and the database. It checks who owns a dataset before anything else happens.
- **The trainer** gets a table and settings and returns numbers. It is a separate service because scikit-learn and Qiskit are Python libraries. It cannot be reached from outside.

### How an experiment runs

```mermaid
sequenceDiagram
    participant B as Browser
    participant J as Spring Boot
    participant D as PostgreSQL
    participant P as Trainer
    B->>J: Start with these settings
    J->>P: Do they fit the data?
    P-->>J: Yes, or an explanation
    J->>D: Save the experiment as QUEUED
    J-->>B: Experiment number, at once
    loop ExperimentWorker, for each of the 9 steps
        J->>P: Data, settings, step
        P-->>J: Result
        J->>D: Save this result
    end
    loop Every second until done
        B->>J: How far is it?
        J-->>B: Results so far
    end
```

Training takes much longer than a web request should. So the experiment goes into a queue, which is simply the `experiments` table, and the report fills up step by step. The 9 steps are the circuits, the 6 models, the noise test and the data size test.

### How the comparison stays fair

```mermaid
flowchart TD
    A["Table"] --> B["Sample of up to 300 rows<br/>same mix of classes"]
    B --> C["Split into 5 parts"]
    C --> D["4 parts to learn from"]
    C --> E["1 part to test"]
    D --> F["Learn cleaning, scaling and PCA<br/>from these 4 parts only"]
    F --> G["Tune and train each model<br/>on these 4 parts only"]
    G --> H["Predict the test part"]
    E --> H
    H --> I["Repeat until each part was tested once<br/>then average the scores"]
```

If cleaning or tuning saw the test rows, every score would be too good. A test guards against this: with random class labels, the models must score about 50%.

## Run it

You need Docker.

```bash
cp .env.example .env
```

Set `POSTGRES_PASSWORD` in `.env`, then:

```bash
docker compose up --build
```

Open http://localhost:8086, create an account and choose an example.

<details>
<summary>Run the parts without Docker</summary>

You need Python 3.13, Java 21, Maven, Node 22 and PostgreSQL. Create an empty database called `qmlcare`. Use one terminal for each part.

```bash
cd trainer && python -m venv .venv && . .venv/bin/activate && pip install -r requirements-dev.txt && uvicorn app.main:app --port 8001
```

```bash
cd backend && DATABASE_URL=jdbc:postgresql://localhost:5432/qmlcare DATABASE_USER=postgres DATABASE_PASSWORD=... COOKIE_SECURE=false mvn spring-boot:run
```

```bash
cd frontend && npm install && npm run dev
```
</details>

## Tests

| Part | Command | What it covers |
|---|---|---|
| Trainer | `python -m pytest` | 36 tests: file checks, preprocessing, quantum shortcuts against the real circuits, no leaks from test rows |
| Backend | `mvn test` | 6 tests with a real PostgreSQL: upload, queue, failures, access rights, login limit |
| Frontend | `npm test` | 5 tests of the conclusion text and the CSV export |
| Whole system | `BASE_URL=http://localhost:8086 npm run e2e` | 4 journeys in a real browser |

The backend tests delete all users, so give them their own database. GitHub Actions runs everything on each push.

## Project structure

```
trainer/     Python: data.py (tables), circuits.py, quantum_kernel.py, vqc.py, experiment.py (comparison)
backend/     Java: account, dataset, experiment and trainer packages, database schema in db/migration
frontend/    React: pages, components, and lib for logic without a user interface
docs/        design, quantum models, deployment, screenshots
```

## Limits

- The circuits run on a **simulator**, not on quantum hardware. The noise model is simple.
- Up to 5 qubits, 300 rows and 4 classes. An ordinary computer handles this easily, so nothing here can show a quantum advantage.
- Small test parts: with 200 rows, one more mistake changes the accuracy of a part by 2.5 points.
- **For learning and research only, not for medical decisions.** Do not upload data that could identify people.

## More

[Design and database](docs/DESIGN.md) · [Quantum models](docs/QUANTUM.md) · [Deployment](docs/DEPLOYMENT.md)

The breast cancer and wine datasets come from the [UCI Machine Learning Repository](https://archive.ics.uci.edu/) and are included in scikit-learn.
