package com.qmlcare.dataset;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;

/** Every query includes the owner, so nobody can reach another person's data by guessing its number. */
@Repository
public class DatasetStore {

    public record Overview(long id, String name, int rows, int columns, int experiments, Instant createdAt) {
    }

    public record Dataset(long id, String name, JsonNode profile) {
    }

    private final JdbcClient db;
    private final JsonMapper json;

    DatasetStore(JdbcClient db, JsonMapper json) {
        this.db = db;
        this.json = json;
    }

    List<Overview> list(long ownerId) {
        return db.sql("""
                SELECT id, name, created_at, (profile ->> 'rows')::int AS row_count, jsonb_array_length(profile -> 'columns') AS column_count,
                       (SELECT count(*) FROM experiments e WHERE e.dataset_id = d.id) AS experiment_count
                FROM datasets d WHERE owner_id = ? ORDER BY id DESC""").param(ownerId)
                .query((row, i) -> new Overview(row.getLong("id"), row.getString("name"), row.getInt("row_count"), row.getInt("column_count"),
                        row.getInt("experiment_count"), row.getObject("created_at", OffsetDateTime.class).toInstant())).list();
    }

    long add(long ownerId, String name, String csv, JsonNode profile) {
        return db.sql("INSERT INTO datasets (owner_id, name, csv, profile, created_at) VALUES (?, ?, ?, ?::jsonb, now()) RETURNING id")
                .params(ownerId, name, csv, profile.toString()).query(Long.class).single();
    }

    public Dataset read(long id, long ownerId) {
        return db.sql("SELECT id, name, profile FROM datasets WHERE id = ? AND owner_id = ?").params(id, ownerId)
                .query((row, i) -> new Dataset(row.getLong("id"), row.getString("name"), json.readTree(row.getString("profile"))))
                .optional().orElseThrow(DatasetStore::notFound);
    }

    public String csv(long id, long ownerId) {
        return db.sql("SELECT csv FROM datasets WHERE id = ? AND owner_id = ?").params(id, ownerId).query(String.class)
                .optional().orElseThrow(DatasetStore::notFound);
    }

    /** The database deletes the experiments and results as well (ON DELETE CASCADE). */
    void delete(long id, long ownerId) {
        if (db.sql("DELETE FROM datasets WHERE id = ? AND owner_id = ?").params(id, ownerId).update() == 0) {
            throw notFound();
        }
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Dataset not found.");
    }
}
