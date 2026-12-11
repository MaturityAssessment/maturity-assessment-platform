package com.master_thesis.maturity_assessment.memberimports;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.auth.models.*;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.config.JwtUtils;
import com.master_thesis.maturity_assessment.organizations.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import java.nio.file.*;
import java.time.*;
import java.util.*;

/** Optional real HTTP harness for Playwright. Only an explicitly provided disposable database. */
@EnabledIfEnvironmentVariable(named="MEMBER_IMPORT_BROWSER",matches="true")
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.DEFINED_PORT,properties={"server.port=58086",
    "spring.jpa.hibernate.ddl-auto=create-drop","spring.flyway.enabled=false","spring.jpa.show-sql=false",
    "jwt.secret=member-import-browser-test-secret-at-least-32-bytes","logging.level.root=WARN","logging.level.org.hibernate.SQL=OFF",
    "app.mail.enabled=false","app.member-imports.worker-enabled=false","app.campaigns.file-cleanup-ms=3600000","app.campaigns.deadline-cleanup-ms=3600000",
    "app.member-imports.delivery-keys={\"v1\":\"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=\"}"})
class MemberImportBrowserServerTest {
    @DynamicPropertySource static void database(DynamicPropertyRegistry p){
        p.add("spring.datasource.url",()->Objects.requireNonNull(System.getenv("MEMBER_IMPORT_TEST_DB_URL")));
        p.add("spring.datasource.username",()->System.getenv().getOrDefault("MEMBER_IMPORT_TEST_DB_USER","renato-desktop"));p.add("spring.datasource.password",()->"");
    }
    @Autowired JdbcTemplate db;@Autowired OrganizationRepository organizations;@Autowired UserRepository users;@Autowired JwtUtils jwt;@Autowired ObjectMapper json;
    @Test void serveDisposableBrowserJourneys()throws Exception {
        db.execute("DROP TABLE IF EXISTS member_import_deliveries,member_import_rows,member_import_batches CASCADE;DROP FUNCTION IF EXISTS protect_member_import_history() CASCADE;ALTER TABLE users DROP COLUMN member_import_batch_id,DROP COLUMN import_administrator_requested");
        db.execute(new String(getClass().getResourceAsStream("/db/migration/V73__reviewed_member_imports.sql").readAllBytes(),java.nio.charset.StandardCharsets.UTF_8));
        db.execute("TRUNCATE organizations,users RESTART IDENTITY CASCADE");
        Organization host=new Organization();host.setName("Browser import organization");host=organizations.saveAndFlush(host);
        Organization platform=new Organization();platform.setName("Browser platform");platform=organizations.saveAndFlush(platform);
        User backup=user(host,"Browser backup owner","backup.browser@example.test",UserRole.USER);
        User admin=user(host,"Browser owner","owner.browser@example.test",UserRole.USER),operator=user(platform,"Browser platform admin","platform.browser@example.test",UserRole.ADMIN);
        Path ready=Path.of("/tmp/member-import-browser.json"),stop=Path.of("/tmp/member-import-browser.stop");Files.deleteIfExists(stop);
        Files.writeString(ready,json.writeValueAsString(Map.of("platformToken",jwt.generateAccessToken(operator),"adminToken",jwt.generateAccessToken(admin),"adminId",admin.getId(),"backupToken",jwt.generateAccessToken(backup),"organizationId",host.getId(),"organizationName",host.getName())));
        Instant until=Instant.now().plusSeconds(600);
        try {while(!Files.exists(stop) && Instant.now().isBefore(until))Thread.sleep(250);org.junit.jupiter.api.Assertions.assertTrue(Files.exists(stop),"Browser harness timed out");}
        finally{Files.deleteIfExists(ready);Files.deleteIfExists(stop);}
    }
    User user(Organization org,String name,String address,UserRole role){User u=new User();u.setName(name);u.setEmail(address);u.setPassword("unused-browser-fixture");u.setRole(role);u.setOrganization(org);u.setOrganizationAccess(OrganizationAccess.ACTIVE);u.setOrganizationAdministrator(true);u.setHelpBalloonsEnabled(false);return users.saveAndFlush(u);}
}
