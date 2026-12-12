package com.master_thesis.maturity_assessment.organizations;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "ORGANIZATIONS_TEST_DB_URL", matches = ".+")
class CampaignPublicationMigrationTest {
    @Test void publicationExpansionPreservesFrozenArchivesAndCanBeRolledBack() throws Exception {
        var previous = new OrganizationCampaignMigrationTest();
        try (var c = previous.fixture(true)) { try {
            previous.migrate(c);
            String frozen = previous.workflow.value(c, "SELECT frozen_summary::text FROM campaigns WHERE id=20");
            var savepoint = c.setSavepoint();
            c.createStatement().execute(previous.workflow.resource("V74__campaign_participation_and_public_reports.sql"));
            assertEquals("0", previous.workflow.value(c, "SELECT count(*) FROM campaign_publications"));
            assertEquals(frozen, previous.workflow.value(c, "SELECT frozen_summary::text FROM campaigns WHERE id=20"));
            c.createStatement().execute("INSERT INTO campaign_publications(campaign_id,published_at,report) VALUES(20,now(),'{\"schemaVersion\":1,\"name\":\"Public benchmark\"}')");
            assertEquals("1", previous.workflow.value(c, "SELECT count(*) FROM campaign_publications"));
            previous.workflow.rejects(c, "UPDATE campaigns SET description='Changed archive' WHERE id=20", "23514");
            c.rollback(savepoint);
            assertNull(previous.workflow.value(c, "SELECT to_regclass('campaign_publications')"));
            c.createStatement().execute(previous.workflow.resource("V74__campaign_participation_and_public_reports.sql"));
            assertEquals(frozen, previous.workflow.value(c, "SELECT frozen_summary::text FROM campaigns WHERE id=20"));
        } finally { c.rollback(); } }
    }
}
