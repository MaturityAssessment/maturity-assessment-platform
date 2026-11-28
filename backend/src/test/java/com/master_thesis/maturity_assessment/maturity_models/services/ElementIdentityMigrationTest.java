package com.master_thesis.maturity_assessment.maturity_models.services;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

/** Runs the actual migration in a disposable transaction, preserving legacy data. */
@EnabledIfEnvironmentVariable(named = "MODEL_IDENTITY_TEST_DB_URL", matches = ".+")
class ElementIdentityMigrationTest {
    @Test void migrationBackfillsUniqueIdentitiesWithoutChangingCodesOrRows() throws Exception {
        try (Connection connection = DriverManager.getConnection(System.getenv("MODEL_IDENTITY_TEST_DB_URL"),
                System.getenv().getOrDefault("DB_USERNAME", "postgres"), System.getenv().getOrDefault("DB_PASSWORD", ""))) {
            connection.setAutoCommit(false);
            try (Statement sql = connection.createStatement()) {
                String schema = "identity_" + UUID.randomUUID().toString().replace("-", "");
                sql.execute("CREATE SCHEMA " + schema); sql.execute("SET LOCAL search_path TO " + schema);
                for (String table : List.of("dimensions", "modules", "practices", "questions")) {
                    sql.execute("CREATE TABLE " + table + " (id BIGINT PRIMARY KEY, code TEXT NOT NULL)");
                    sql.execute("INSERT INTO " + table + " VALUES (1, 'unchanged'), (2, 'unchanged')");
                }
                try (var resource = getClass().getResourceAsStream("/db/migration/V67__add_stable_model_element_keys.sql")) {
                    assertNotNull(resource); sql.execute(new String(resource.readAllBytes(), StandardCharsets.UTF_8));
                }
                Set<String> identities = new HashSet<>();
                for (String table : List.of("dimensions", "modules", "practices", "questions")) {
                    try (ResultSet rows = sql.executeQuery("SELECT id, code, element_key FROM " + table + " ORDER BY id")) {
                        int count = 0;
                        while (rows.next()) { count++; assertEquals("unchanged", rows.getString("code")); assertTrue(identities.add(UUID.fromString(rows.getString("element_key")).toString())); }
                        assertEquals(2, count);
                    }
                    sql.execute("INSERT INTO " + table + "(id, code) VALUES (3, 'new')");
                    try (ResultSet rows = sql.executeQuery("SELECT element_key FROM " + table + " WHERE id=3")) {
                        assertTrue(rows.next()); assertTrue(identities.add(UUID.fromString(rows.getString(1)).toString()));
                    }
                }
            } finally { connection.rollback(); }
        }
    }
}
