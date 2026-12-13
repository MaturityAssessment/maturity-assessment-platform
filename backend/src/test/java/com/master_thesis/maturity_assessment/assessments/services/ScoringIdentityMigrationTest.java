package com.master_thesis.maturity_assessment.assessments.services;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import java.sql.DriverManager;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named="SCORING_TEST_DB_URL",matches=".+")
class ScoringIdentityMigrationTest {
    @Test void additiveMigrationPreservesHistoricalValuesAndCanBeRehearsedTwice() throws Exception {
        try(var connection=DriverManager.getConnection(System.getenv("SCORING_TEST_DB_URL"),System.getenv().getOrDefault("SCORING_TEST_DB_USER","renato-desktop"),"")) {
            connection.setAutoCommit(false);
            try(var statement=connection.createStatement()) {
                statement.execute("CREATE SCHEMA scoring_migration_test");statement.execute("SET LOCAL search_path TO scoring_migration_test");
                statement.execute("CREATE TABLE assessments(id bigint PRIMARY KEY,overall_average double precision,overall_percentage_score double precision,element_results jsonb)");
                statement.execute("CREATE TABLE dimension_results(id bigint PRIMARY KEY,total_score double precision NOT NULL)");
                statement.execute("INSERT INTO assessments VALUES(560,4.7,92.5,'[{\"normalizedScore\":0.84}]')");
                statement.execute("INSERT INTO dimension_results VALUES(1,12.5)");
                var migration=new ClassPathResource("db/migration/V75__scoring_calculation_identity.sql");
                ScriptUtils.executeSqlScript(connection,migration);ScriptUtils.executeSqlScript(connection,migration);
                try(var result=statement.executeQuery("SELECT overall_average,overall_percentage_score,element_results::text,scoring_calculation_identity,overall_maturity_level_number FROM assessments WHERE id=560")) {
                    assertTrue(result.next());assertEquals(4.7,result.getDouble(1));assertEquals(92.5,result.getDouble(2));
                    assertEquals("[{\"normalizedScore\": 0.84}]",result.getString(3));assertNull(result.getObject(4));assertNull(result.getObject(5));
                }
                statement.execute("UPDATE dimension_results SET total_score=NULL WHERE id=1");
                try(var result=statement.executeQuery("SELECT count(*) FROM assessment_scoring_repairs")){assertTrue(result.next());assertEquals(0,result.getInt(1));}
            } finally { connection.rollback(); }
        }
    }
}
