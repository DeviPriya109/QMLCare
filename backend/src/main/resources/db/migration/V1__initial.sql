CREATE TABLE users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name     VARCHAR(100) NOT NULL,
    email         VARCHAR(255) NOT NULL UNIQUE CHECK (email = lower(email)),
    password_hash VARCHAR(255) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL
);

CREATE TABLE datasets (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id   BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       VARCHAR(100) NOT NULL,
    csv        TEXT         NOT NULL,
    -- What the trainer found in the file: columns, gaps, possible targets.
    profile    JSONB        NOT NULL,
    created_at TIMESTAMPTZ  NOT NULL
);
CREATE INDEX datasets_owner ON datasets (owner_id);

-- One comparison of all models. It is also the job queue: waiting jobs have the status QUEUED.
CREATE TABLE experiments (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    dataset_id BIGINT      NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
    status     VARCHAR(10) NOT NULL CHECK (status IN ('QUEUED', 'RUNNING', 'DONE')),
    settings   JSONB       NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX experiments_dataset ON experiments (dataset_id);
CREATE INDEX experiments_waiting ON experiments (id) WHERE status <> 'DONE';

CREATE TABLE results (
    experiment_id BIGINT      NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    step          VARCHAR(20) NOT NULL,
    output        JSONB,
    error         VARCHAR(300),
    PRIMARY KEY (experiment_id, step),
    CHECK ((output IS NULL) <> (error IS NULL))
);
