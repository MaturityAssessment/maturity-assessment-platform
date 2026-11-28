# Backend - Maturity Assessment Platform

## Overview

This is the backend REST API for the Maturity Assessment Platform, built with Spring Boot 3.4.4 and Java 21.

## Technology Stack

- **Framework**: Spring Boot 3.4.4
- **Language**: Java 21
- **Build Tool**: Maven
- **ORM**: Hibernate/JPA
- **Database**: PostgreSQL
- **Security**: Spring Security + JWT (JJWT 0.11.5)
- **Additional Libraries**:
  - Lombok (boilerplate reduction)
  - Jackson (JSON processing)

## Project Structure

```
backend/
├── src/
│   ├── main/
│   │   ├── java/com/master_thesis/maturity_assessment/
│   │   │   ├── auth/                       # Authentication & User Management
│   │   │   │   ├── controllers/
│   │   │   │   │   ├── AuthenticationController.java  # Login/Register/Refresh
│   │   │   │   │   ├── AdminController.java           # User CRUD (ADMIN)
│   │   │   │   │   └── UserController.java            # Current user info
│   │   │   │   ├── dto/
│   │   │   │   │   ├── AuthenticationRequest.java
│   │   │   │   │   ├── AuthenticationResponse.java
│   │   │   │   │   ├── RefreshTokenRequest.java
│   │   │   │   │   ├── CreateUserRequest.java
│   │   │   │   │   ├── UpdateUserRequest.java
│   │   │   │   │   └── UserDTO.java
│   │   │   │   ├── models/
│   │   │   │   │   ├── User.java
│   │   │   │   │   ├── UserRole.java
│   │   │   │   │   └── RefreshToken.java
│   │   │   │   ├── repository/
│   │   │   │   │   ├── UserRepository.java
│   │   │   │   │   └── RefreshTokenRepository.java
│   │   │   │   ├── services/
│   │   │   │   │   └── RefreshTokenService.java
│   │   │   │   └── utils/
│   │   │   │       └── RoleUtils.java
│   │   │   │
│   │   │   ├── assessments/               # Assessment & Evidence Management
│   │   │   │   ├── controllers/
│   │   │   │   │   ├── AssessmentController.java
│   │   │   │   │   └── EvidenceController.java
│   │   │   │   ├── dto/
│   │   │   │   │   ├── AssessmentRequest.java
│   │   │   │   │   ├── AssessmentResponse.java
│   │   │   │   │   ├── DimensionResultResponse.java
│   │   │   │   │   └── EvidenceDTO.java
│   │   │   │   ├── models/
│   │   │   │   │   ├── Assessment.java
│   │   │   │   │   ├── DimensionResult.java
│   │   │   │   │   └── Evidence.java
│   │   │   │   ├── repository/
│   │   │   │   │   ├── AssessmentRepository.java
│   │   │   │   │   ├── DimensionResultRepository.java
│   │   │   │   │   └── EvidenceRepository.java
│   │   │   │   └── services/
│   │   │   │       ├── AssessmentService.java
│   │   │   │       ├── EvidenceService.java
│   │   │   │       └── FileStorageService.java
│   │   │   │
│   │   │   ├── maturity-models/           # Model, Domain & Scoring Management
│   │   │   │   ├── controllers/
│   │   │   │   │   ├── MaturityModelController.java
│   │   │   │   │   └── DomainController.java
│   │   │   │   ├── dto/
│   │   │   │   │   ├── MaturityModelDTO.java
│   │   │   │   │   ├── MaturityModelSummaryDTO.java
│   │   │   │   │   ├── MaturityLevelDTO.java
│   │   │   │   │   ├── DimensionDTO.java
│   │   │   │   │   ├── ModuleDTO.java
│   │   │   │   │   ├── PracticeDTO.java
│   │   │   │   │   ├── QuestionDTO.java
│   │   │   │   │   ├── DomainDTO.java
│   │   │   │   │   ├── CreateDomainRequest.java
│   │   │   │   │   ├── WorkbookImportIssue.java
│   │   │   │   │   ├── WorkbookImportSource.java
│   │   │   │   │   └── WorkbookParseResult.java
│   │   │   │   ├── models/
│   │   │   │   │   ├── MaturityModel.java
│   │   │   │   │   ├── MaturityLevel.java
│   │   │   │   │   ├── Dimension.java
│   │   │   │   │   ├── Module.java
│   │   │   │   │   ├── Practice.java
│   │   │   │   │   ├── Question.java
│   │   │   │   │   └── Domain.java
│   │   │   │   ├── repository/
│   │   │   │   │   ├── MaturityModelRepository.java
│   │   │   │   │   ├── DomainRepository.java
│   │   │   │   │   └── QuestionRepository.java
│   │   │   │   └── services/
│   │   │   │       ├── MaturityModelService.java
│   │   │   │       ├── MaturityScoringService.java
│   │   │   │       ├── DomainService.java
│   │   │   │       └── MaturityModelWorkbookParser.java
│   │   │   │
│   │   │   ├── config/                    # Configuration Classes
│   │   │   │   ├── SecurityConfig.java
│   │   │   │   ├── JwtAuthFilter.java
│   │   │   │   ├── JwtUtils.java
│   │   │   │   ├── UserDetailsConfig.java
│   │   │   │   ├── DataInitializer.java
│   │   │   │   ├── GlobalExceptionHandler.java
│   │   │   │   ├── ErrorResponse.java
│   │   │   │   ├── ResourceNotFoundException.java
│   │   │   │   ├── AuthorizationException.java
│   │   │   │   └── IllegalOperationException.java
│   │   │   │
│   │   │   └── MaturityAssessmentApplication.java
│   │   │
│   │   └── resources/
│   │       └── application.properties
│   │
│   └── test/
│       └── java/com/master_thesis/maturity_assessment/
│           └── MaturityAssessmentApplicationTests.java
│
├── mvnw                               # Maven Wrapper script (Unix)
├── mvnw.cmd                          # Maven Wrapper script (Windows)
└── pom.xml                           # Maven dependencies
```

## Quick Start

### Prerequisites

- Java 21 JDK
- PostgreSQL running on port 5432
- Database named `maturity-db` created

### Running the Application

```bash
# Create the ignored local configuration first
cp .env.template .env

# Using Maven Wrapper (recommended)
./mvnw spring-boot:run

# Or run the compiled JAR
./mvnw clean package
java -jar target/maturity_assessment-0.0.1-SNAPSHOT.jar
```

The application will start on **http://localhost:8080**

Docker Compose is reserved for the online VM deployment. See the root
[Getting Started guide](../GETTING_STARTED.md) for local database and first-user
bootstrap instructions.

## Configuration

Copy `.env.template` to the ignored `.env` and configure the database connection
and `JWT_SECRET`. `application.properties` maps those environment variables to
Spring properties and contains only non-secret application defaults. Keep
`SPRING_FLYWAY_ENABLED=false` only for a brand-new local database. Normal startup
uses `HIBERNATE_DDL_AUTO=validate`; existing Flyway-managed databases should set
`SPRING_FLYWAY_ENABLED=true` so pending migrations run before validation. See the
root setup guide for the explicit empty-database bootstrap and the legacy baseline
limitation. Do not use Hibernate `update` to upgrade a populated database.

### Gmail campaign invitations and password resets

Campaign creation automatically queues one personalized invitation email per
participant after the database transaction commits. Each message contains the
respondent's `/assessment?campaignId=...` link. The recipient signs in with
normal bearer authentication; the campaign ID grants no access on its own.
Existing accounts are reused. New recipients register with a fixed organization
and chosen password, then wait for platform approval and organization data access. Admin-created accounts receive temporary
credentials and complete password/profile setup. `CampaignParticipant` represents
campaign membership linked to a `User`, rather than a separate account type.
See the [identity and legacy-code map](../docs/campaign-identity-map.md).

Copy the credential placeholders and fill in the custom Gmail account:

```bash
cp .env.template .env
```

```dotenv
APP_MAIL_ENABLED=true
MAIL_USERNAME=your-campaign-account@gmail.com
MAIL_PASSWORD=your-16-character-google-app-password
MAIL_FROM=your-campaign-account@gmail.com
APP_FRONTEND_URL=http://localhost:3000/filipevm
```

Enable 2-Step Verification on the Google account and create a
[Google App Password](https://support.google.com/accounts/answer/185833) for
`MAIL_PASSWORD`; remove the spaces Google uses when displaying it, and do not
use or commit the normal account password.

Spring Boot automatically imports `backend/.env` when started from either the
repository root or the `backend/` directory. A manual backend run therefore
needs no shell export:

```bash
./mvnw spring-boot:run
```

Restart the backend after changing `.env` because configuration is loaded only
at startup. OS environment variables and JVM/system properties override values
from the file.

Email is disabled by default. Campaign SMTP delivery runs asynchronously after commit,
so a temporary Gmail failure is logged without rolling back the newly created
campaign. This POC does not yet persist delivery status or retry failed mail.

Admin password resets use the same mail configuration. They send synchronously:
disabled email, a missing sender, or an SMTP failure returns `503` and rolls back
the password reset. Temporary passwords expire in 24 hours and must be changed
after sign-in. Both user password changes and admin resets revoke all sessions.
For Flyway-managed installations, migration `V42` adds password-version and
temporary-password state; Hibernate-managed local databases add these fields
with safe defaults for existing accounts.

The persistence tests require an explicitly disposable PostgreSQL database:

```bash
PASSWORD_TEST_DB_URL=jdbc:postgresql://localhost:5432/password_flows_test \
PASSWORD_TEST_DB_USER=postgres \
./mvnw -Dtest=PasswordPersistenceIntegrationTest test
```

The tests create and drop their schema and use mocked email delivery. Never
point `PASSWORD_TEST_DB_URL` at an application database.

## API documentation

The [API guide](./docs/api/README.md) contains onboarding, authentication,
conventions, workflows, and a complete linked endpoint reference.
Start with [your first request](./docs/api/getting-started.md), or browse the
[endpoint index](./docs/api/README.md#endpoint-index).

When changing an endpoint, follow the
[documentation maintenance guide](./docs/api/maintaining.md).

## Related Documentation

- [Project Overview](../PROJECT_OVERVIEW.md)
- [Architecture](../ARCHITECTURE.md)
- [Getting Started](../GETTING_STARTED.md)
- [API Documentation](./docs/api/README.md)
- [Database Schema](../DATABASE_SCHEMA.md)
- [Development Guide](./DEVELOPMENT_GUIDE.md)

## Resources

- [Spring Boot Documentation](https://spring.io/projects/spring-boot)
- [Spring Security Documentation](https://spring.io/projects/spring-security)
- [Hibernate Documentation](https://hibernate.org/orm/documentation/)
- [JWT.io](https://jwt.io/)
- [Lombok Documentation](https://projectlombok.org/)

## Historical campaign account migration (V43)

This describes the historical V43 release. Do not replay its reset as part of an organization upgrade; use the [V61 release procedure](docs/operations/organizations-release.md). V43 required deploying the matching frontend/backend and applying the migration before serving traffic. Hibernate `update` alone is insufficient: the migration removes legacy constraints and adds the case-insensitive email index required by account provisioning. It deletes all existing campaigns, their participants, and associated assessment/evidence/result records; it preserves users and standalone assessments. Legacy invitation links stop working. Existing case-insensitive duplicate user emails must be resolved before the unique index can be created.

The migration does not delete evidence blobs from disk or object storage. Any orphaned campaign files require separate housekeeping. Do not delete standalone evidence files.

V61 supersedes email-only campaign provisioning: unknown recipients remain email invitations until registration supplies a fixed organization. Platform approval and organization access are independent. Existing account credentials and affiliation remain intact.

Disposable database verification includes `PasswordPersistenceIntegrationTest` and `CampaignAccountMigrationTest`, using `PASSWORD_TEST_DB_URL` and `PASSWORD_TEST_DB_USER` as above.

## Organizations and membership (V61)

Every account belongs to one fixed organization. Registration creates one, selects
an existing one and requests access, or accepts a membership invitation. Platform
account approval is separate from organization access. Organization administrators
manage details, members, informative roles and invitations while retaining one
active administrator. Authorized members can read their organization's assessments
through the usual **Dashboard** and standard assessment flow, without gaining
another account's individual editing rights.

See [API contracts](docs/api/reference/organizations.md), the
[read-only preflight](docs/operations/organization-preflight.sql), and the
[data-preserving release procedure](docs/operations/organizations-release.md).

## Shared assessments (V62)

Host organization administrators create fresh shared work or convert an unsubmitted
standalone draft in place. Accepted individual/organization invitations provide
assessment-scoped reading. Explicit module assignments and exclusive practice
leases govern editing; practice saves preserve other contributors' content. Only
host administrators submit the latest persisted content. Dashboard discovers all
readable work, and old organization-viewer links redirect to standard flow.

See the [shared API](docs/api/reference/shared-assessments.md),
[preflight](docs/operations/shared-assessments-preflight.sql), and
[V62 release procedure](docs/operations/shared-assessments-release.md).
`SHARED_ASSESSMENT_LEASE_SECONDS` defaults to 90; browser heartbeats run every 25
seconds. New organization-mode campaigns, deadline policies and creator reporting
remain deferred to their owning campaign plan.
