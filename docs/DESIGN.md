# Design

## Database

```mermaid
erDiagram
    users ||--o{ datasets : owns
    datasets ||--o{ experiments : "is used in"
    experiments ||--o{ results : "has one per step"
    datasets {
        text csv "the file"
        jsonb profile "columns, gaps, targets"
    }
    experiments {
        varchar status "QUEUED, RUNNING, DONE"
        jsonb settings
    }
    results {
        varchar step
        jsonb output "or an error"
    }
```

- Files are at most 2 MB, so they are stored in the database. There is no second storage to back up or protect.
- Profiles and outputs are JSON because they are always read as a whole and come from the trainer in that form.
- Deleting a dataset deletes its experiments and results (`ON DELETE CASCADE`).

## Preprocessing

| Column | Treatment |
|---|---|
| Numbers | Gaps get the median, then average 0 and spread 1 |
| Categories (up to 20 values, or true/false) | One 0/1 column for each value; a gap is its own category |
| Text with more values | Left out |

PCA then combines the result into one number for each qubit. "SVM, all columns" skips this step and shows what it costs.

## Tuning

| Model | Options |
|---|---|
| Logistic regression | 4 values of C |
| Random forest | None, 200 trees |
| SVM | 4 values of C × 3 widths |
| Quantum kernel | 4 values of C × 3 scales |
| Variational classifier | 3 scales, chosen with one split because training is slow |

The SVM and the quantum kernel get the same number of options, so neither has an unfair advantage.

## Job queue

`ExperimentWorker` looks for waiting experiments every half second. It takes one with `FOR UPDATE SKIP LOCKED`, so two workers can never take the same one. Each result is saved at once. If the server stops, the experiment goes back into the queue at the next start and continues with the missing steps. That reset assumes **one backend server**. Each user can have one unfinished experiment at a time.

## API

| Request | Purpose |
|---|---|
| `POST /api/auth/register`, `/login`, `/logout`, `GET /api/auth/me` | Account |
| `GET /api/datasets`, `POST /api/datasets` | List datasets, upload a file |
| `POST /api/datasets/examples/{name}` | Add an example |
| `GET`, `DELETE /api/datasets/{id}` | Columns of a dataset, delete it |
| `POST /api/datasets/{id}/experiments` | Start an experiment, answers with 202 and its number |
| `GET /api/datasets/{id}/experiments` | The last 20 experiments |
| `GET /api/experiments/{id}` | Status and results so far |

Swagger lists all of it at `/api/docs`. Errors look like `{"detail": "Use 2 to 5 qubits."}`.

## Security

- Passwords are stored as BCrypt hashes. Five wrong logins lock the email for a while.
- The session cookie cannot be read by scripts, and changing requests need a CSRF token.
- Every query for a dataset or experiment includes the owner. Other people's data looks like it does not exist.
- All SQL uses parameters. File size, rows, columns and text encoding are checked before anything is stored.
- The trainer and the database have no public port.
