package com.qmlcare.experiment;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/** Experiments and their results. The table is also the job queue, which needs FOR UPDATE SKIP LOCKED. */
@Repository
class ExperimentStore {

    record Job(long id, Settings settings, String csv) {
    }

    record Result(Step step, JsonNode output, String error) {
    }

    record Experiment(long id, long datasetId, String datasetName, String status, Settings settings, Instant createdAt, List<Result> results) {
    }

    record Summary(long id, String status, Settings settings, Instant createdAt, String bestModel, Double bestF1) {
    }

    private final JdbcClient db;
    private final JsonMapper json;

    ExperimentStore(JdbcClient db, JsonMapper json) {
        this.db = db;
        this.json = json;
    }

    long add(long datasetId, Settings settings) {
        return db.sql("INSERT INTO experiments (dataset_id, status, settings, created_at) VALUES (?, 'QUEUED', ?::jsonb, now()) RETURNING id")
                .params(datasetId, json.writeValueAsString(settings)).query(Long.class).single();
    }

    boolean hasUnfinished(long ownerId) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM experiments e JOIN datasets d ON d.id = e.dataset_id
                               WHERE d.owner_id = ? AND e.status <> 'DONE')""").param(ownerId).query(Boolean.class).single();
    }

    /** Takes the oldest waiting job. SKIP LOCKED lets several workers ask at once without getting the same one. */
    @Transactional
    Optional<Job> takeNext() {
        return db.sql("""
                UPDATE experiments e SET status = 'RUNNING' FROM datasets d
                WHERE d.id = e.dataset_id
                  AND e.id = (SELECT id FROM experiments WHERE status = 'QUEUED' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
                RETURNING e.id, e.settings, d.csv""")
                .query((row, i) -> new Job(row.getLong("id"), settings(row), row.getString("csv"))).optional();
    }

    /** Returns false when the dataset was deleted in the meantime. */
    boolean addResult(long experimentId, Result result) {
        return db.sql("""
                INSERT INTO results (experiment_id, step, output, error) SELECT id, ?, ?::jsonb, ? FROM experiments WHERE id = ?""")
                .params(result.step().name(), result.output() == null ? null : result.output().toString(), result.error(), experimentId)
                .update() == 1;
    }

    List<Step> finishedSteps(long experimentId) {
        return db.sql("SELECT step FROM results WHERE experiment_id = ?").param(experimentId).query(Step.class).list();
    }

    void finish(long experimentId) {
        db.sql("UPDATE experiments SET status = 'DONE' WHERE id = ?").param(experimentId).update();
    }

    /** Jobs that were running when the server stopped. */
    int requeueInterrupted() {
        return db.sql("UPDATE experiments SET status = 'QUEUED' WHERE status = 'RUNNING'").update();
    }

    Optional<Experiment> find(long id, long ownerId) {
        List<Result> results = db.sql("SELECT step, output, error FROM results WHERE experiment_id = ?").param(id)
                .query((row, i) -> new Result(Step.valueOf(row.getString("step")),
                        row.getString("output") == null ? null : json.readTree(row.getString("output")), row.getString("error")))
                .list().stream().sorted(Comparator.comparing(Result::step)).toList();
        return db.sql("""
                SELECT e.*, d.name FROM experiments e JOIN datasets d ON d.id = e.dataset_id WHERE e.id = ? AND d.owner_id = ?""")
                .params(id, ownerId)
                .query((row, i) -> new Experiment(row.getLong("id"), row.getLong("dataset_id"), row.getString("name"), row.getString("status"),
                        settings(row), instant(row), results)).optional();
    }

    /** The last 20 experiments with a dataset, each with its best model. */
    List<Summary> history(long datasetId, long ownerId) {
        return db.sql("""
                SELECT e.id, e.status, e.settings, e.created_at, best.step, best.f1
                FROM experiments e JOIN datasets d ON d.id = e.dataset_id
                LEFT JOIN LATERAL (SELECT step, (output #>> '{f1,mean}')::float8 AS f1 FROM results
                                   WHERE experiment_id = e.id AND output -> 'f1' IS NOT NULL ORDER BY f1 DESC LIMIT 1) best ON TRUE
                WHERE e.dataset_id = :dataset AND d.owner_id = :owner ORDER BY e.id DESC LIMIT 20""")
                .param("dataset", datasetId).param("owner", ownerId)
                .query((row, i) -> new Summary(row.getLong("id"), row.getString("status"), settings(row), instant(row),
                        row.getString("step"), row.getObject("f1", Double.class))).list();
    }

    private Settings settings(ResultSet row) throws SQLException {
        return json.readValue(row.getString("settings"), Settings.class);
    }

    private static Instant instant(ResultSet row) throws SQLException {
        return row.getObject("created_at", OffsetDateTime.class).toInstant();
    }
}
