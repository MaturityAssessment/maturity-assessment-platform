# Database Schema Documentation

Model element identity (V67): `dimensions`, `modules`, `practices`, and `questions`
each have an indexed, non-null `element_key VARCHAR(36)` with a UUID default.
This logical identity is independent of the row's primary key and public code.
New model lineages receive fresh keys; immutable versions retain existing keys
while receiving new database row IDs. Writes check uniqueness and source-version/type
ownership. Migration backfills existing rows independently; historical continuity
is not inferred from mutable codes or positions.

## Overview

The Maturity Assessment Platform uses **PostgreSQL** as its database management system. Versioned changes and data backfills are managed by **Flyway**. Hibernate validates the schema at normal startup.

**Schema Management Strategy:**

- Versioned migrations: `backend/src/main/resources/db/migration`
- Normal startup: `spring.jpa.hibernate.ddl-auto=validate`
- Empty local database bootstrap only: explicitly set `HIBERNATE_DDL_AUTO=update` for the first run, then remove that override (see `GETTING_STARTED.md`).

## Database Information

- **Database Name:** `maturity-db`
- **Default User:** `postgres`
- **Default Port:** `5432`
- **Dialect:** PostgreSQL

## Entity Relationship Diagram

```
┌─────────────────┐
│     users       │
└───┬─────────┬───┘
    │ 1       │ 1
    │         │
    │ *       │ *
┌───▼───┐ ┌───▼────────────┐
│refresh│ │  assessments   │
│tokens │ └───┬────────┬───┘
└───────┘     │ 1      │ 1
              │        │
              │ *      │ *
       ┌──────▼─────┐ ┌▼────────┐
       │ dimension  │ │evidence │
       │ _results   │ └─────────┘
       └────────────┘

┌─────────────┐
│   domains   │
└──────┬──────┘
       │ 1
       │
       │ *
┌──────▼───────────────┐
│   maturity_models    │
└──┬──────┬────────────┘
   │ 1    │ 1
   │      │
   │ *    │ *
┌──▼────┐ ┌▼──────────┐
│levels │ │dimensions │
└───────┘ └──────┬────┘
                 │ 1
                 │
                 │ *
          ┌──────▼───┐
          │ modules  │
          └──────┬───┘
                 │ 1
                 │
                 │ *
          ┌──────▼────┐
          │ practices │
          └──────┬────┘
                 │ 1
                 │
                 │ *
          ┌──────▼────┐
          │ questions │
          └───────────┘
```

Campaign execution adds the normalized path
`campaigns → campaign_participants → assessments → question_evaluations`.
Campaigns also reference their creator in `users` and one exact row in
`maturity_models`.

## Tables

### 1. users

Stores user accounts and authentication information.

**Table Name:** `users`

| Column            | Type         | Constraints      | Description                              |
| ----------------- | ------------ | ---------------- | ---------------------------------------- |
| id                | BIGSERIAL    | PRIMARY KEY      | Auto-incrementing user ID                |
| email             | VARCHAR(255) | UNIQUE, NOT NULL | User email (used as username)            |
| password          | VARCHAR(255) | NOT NULL         | BCrypt hashed password                   |
| password_version | BIGINT | NOT NULL, DEFAULT 0 | Credential version checked by access/refresh tokens |
| password_change_required | BOOLEAN | NOT NULL, DEFAULT false | Temporary password must be replaced before using the app |
| temporary_password_expires_at | TIMESTAMPTZ | | Expiry for admin-generated temporary passwords |
| name              | VARCHAR(255) |                  | User's display name                      |
| organization_name | VARCHAR(255) |                  | Legacy name provenance; API display derives from organization                      |
| role              | VARCHAR(50)  | NOT NULL         | User role (USER/CURATOR/ADMIN) |

**Indexes:**

- Primary key on `id`
- Unique index on `email`

**Notes:**

- Implements Spring Security's `UserDetails` interface
- Password must be hashed with BCrypt before storage
- Email is used as the username for authentication
- Role hierarchy: ADMIN > CURATOR > USER

---

### 2. refresh_tokens

Stores JWT refresh tokens for token rotation.

**Table Name:** `refresh_tokens`

| Column     | Type         | Constraints           | Description              |
| ---------- | ------------ | --------------------- | ------------------------ |
| id         | BIGSERIAL    | PRIMARY KEY           | Auto-incrementing ID     |
| token      | VARCHAR(255) | UNIQUE, NOT NULL      | Refresh token string     |
| user_id    | BIGINT       | FOREIGN KEY, NOT NULL | Reference to users       |
| expiry_date| TIMESTAMP    | NOT NULL              | Token expiration date    |
| created_at | TIMESTAMP    | NOT NULL              | Token creation timestamp |
| revoked    | BOOLEAN      | NOT NULL, DEFAULT false | Whether token is revoked |
| password_version | BIGINT | NOT NULL, DEFAULT 0 | Credential version when this token was issued |

**Foreign Keys:**

- `user_id` → `users(id)` ON DELETE CASCADE

---

### 3. domains

Stores domain categories for organizing maturity models.

**Table Name:** `domains`

| Column     | Type         | Constraints      | Description            |
| ---------- | ------------ | ---------------- | ---------------------- |
| id         | BIGSERIAL    | PRIMARY KEY      | Auto-incrementing ID   |
| name       | VARCHAR(255) | UNIQUE, NOT NULL | Domain name            |
| description| TEXT         |                  | Domain description     |
| created_at | TIMESTAMP    | NOT NULL         | Creation timestamp     |
| updated_at | TIMESTAMP    |                  | Last update timestamp  |

---

### 4. maturity_models

Stores maturity model definitions.

**Table Name:** `maturity_models`

| Column         | Type         | Constraints             | Description                          |
| -------------- | ------------ | ----------------------- | ------------------------------------ |
| id             | BIGSERIAL    | PRIMARY KEY             | Auto-incrementing model ID           |
| name           | VARCHAR(255) | NOT NULL                | Model name                           |
| description    | TEXT         |                         | Model description                    |
| changelog_markdown | TEXT     |                         | Markdown release notes for this exact version |
| is_active      | BOOLEAN      | NOT NULL, DEFAULT false | Whether this model version is active |
| auto_evaluated | BOOLEAN      | NOT NULL, DEFAULT true  | Whether scoring is automatic         |
| aggregation_rule | VARCHAR(32) | NOT NULL, DEFAULT `WEIGHTED_AVERAGE` | Dimensions → overall rule |
| version        | INTEGER      | NOT NULL, DEFAULT 1     | Model version number                 |
| base_model_id  | BIGINT       |                         | Links versions of same model (FK to self) |
| domain_id      | BIGINT       | FOREIGN KEY             | Reference to domains                 |
| created_by_user_id | BIGINT   | FOREIGN KEY, nullable   | User who created this exact version  |
| created_at     | TIMESTAMP    | NOT NULL                | Creation timestamp                   |
| updated_at     | TIMESTAMP    |                         | Last update timestamp                |

**Foreign Keys:**

- `domain_id` → `domains(id)`
- `created_by_user_id` → `users(id)` (`ON DELETE SET NULL`)

**Indexes:**

- `ux_maturity_models_one_active_version_per_lineage` is a partial unique index
  on `COALESCE(base_model_id, id)` for rows where `is_active IS TRUE`. It is
  created by migration V23 and permits only one active version per model
  lineage.

**Business Rules:**

- Multiple model lineages in the same domain can have `is_active = true`
- Only one version within each model lineage can have `is_active = true`
- Activating a version deactivates only another active version in the same
  lineage; models from other lineages are unchanged
- `base_model_id` points to the version 1 model for all versions of the same model
- `changelog_markdown` belongs to one exact version and is not inherited by the next version
- `created_by_user_id` identifies the creator of the exact version, rather than the model lineage
- Aggregation rules are one of `AVERAGE`, `WEIGHTED_AVERAGE`, `MINIMUM`,
  `MAXIMUM`, `SUM`, or `MEDIAN`

---

### 5. maturity_levels

Defines the maturity levels for each model (typically 1-5).

**Table Name:** `maturity_levels`

| Column            | Type         | Constraints           | Description                  |
| ----------------- | ------------ | --------------------- | ---------------------------- |
| id                | BIGSERIAL    | PRIMARY KEY           | Auto-incrementing level ID   |
| number            | INTEGER      | NOT NULL              | Level number (1, 2, 3, etc.) |
| name              | VARCHAR(255) | NOT NULL              | Level name (e.g., "Initial") |
| description       | TEXT         |                       | Level description            |
| maturity_model_id | BIGINT       | FOREIGN KEY, NOT NULL | Reference to maturity_models |
| created_at        | TIMESTAMP    | NOT NULL              | Creation timestamp           |
| updated_at        | TIMESTAMP    |                       | Last update timestamp        |

**Foreign Keys:**

- `maturity_model_id` → `maturity_models(id)` ON DELETE CASCADE

---

### 6. dimensions

Represents assessment dimensions within a maturity model.

**Table Name:** `dimensions`

| Column            | Type         | Constraints           | Description                    |
| ----------------- | ------------ | --------------------- | ------------------------------ |
| id                | BIGSERIAL    | PRIMARY KEY           | Auto-incrementing dimension ID |
| dimension_id      | VARCHAR(255) | NOT NULL              | Human-readable dimension ID    |
| name              | VARCHAR(255) | NOT NULL              | Dimension name                 |
| description       | TEXT         |                       | Dimension description          |
| weight            | DOUBLE       | NOT NULL, DEFAULT 1.0 | Weight factor for overall aggregation |
| aggregation_rule  | VARCHAR(32)  | NOT NULL, DEFAULT `WEIGHTED_AVERAGE` | Modules → dimension rule |
| maturity_model_id | BIGINT       | FOREIGN KEY, NOT NULL | Reference to maturity_models   |
| created_at        | TIMESTAMP    | NOT NULL              | Creation timestamp             |
| updated_at        | TIMESTAMP    |                       | Last update timestamp          |

**Foreign Keys:**

- `maturity_model_id` → `maturity_models(id)` ON DELETE CASCADE

---

### 6a. dimension_mapping_rules

Defines curator-configurable normalized-score thresholds for maturity levels at
the dimension boundary.

| Column        | Type             | Constraints                 | Description |
| ------------- | ---------------- | --------------------------- | ----------- |
| id            | BIGSERIAL        | PRIMARY KEY                 | Rule ID |
| dimension_id  | BIGINT           | FOREIGN KEY, NOT NULL       | Owning dimension |
| level_number  | INTEGER          | NOT NULL                    | Target maturity level |
| minimum_score | DOUBLE PRECISION | NOT NULL, between 0 and 1   | Inclusive normalized lower bound |

Rules are unique by `(dimension_id, level_number)`. Each dimension has one rule
per model maturity level; level 1 starts at `0`, and subsequent thresholds are
strictly increasing. Migration V34 backfills equal-width thresholds.

---

### 6b. gating_rules

Legacy score-adjustment rules, retired by V54. Rows remain for historical preservation;
the application no longer reads or executes them. Practices, modules and dimensions
now store `minimum_coverage` and `minimum_included_count`, percentages in 0–100,
NOT NULL with default zero. See [gating calculations](docs/gating-rules.md).

V54 also adds nullable `coverage`, `included_count` and `score_state` columns to
`assessments` and `dimension_results`, and an `element_results` JSONB snapshot on
`assessments`. The snapshot includes each visible question, practice, module,
dimension and the global result. Withheld results store null scores and maturity
levels. Existing assessments retain null metrics until reevaluated.

Historical table definition:

| Column              | Type         | Constraints | Description |
| ------------------- | ------------ | ----------- | ----------- |
| id                  | BIGSERIAL    | PRIMARY KEY | Rule ID |
| practice_id         | BIGINT       | FOREIGN KEY, nullable | Owning practice |
| module_id           | BIGINT       | FOREIGN KEY, nullable | Owning module |
| dimension_id        | BIGINT       | FOREIGN KEY, nullable | Owning dimension |
| rule_order          | INTEGER      | NOT NULL, non-negative | 0-based evaluation order |
| selection           | VARCHAR(32)  | NOT NULL | `SPECIFIC_CHILD`, `ANY_CHILD`, or `ALL_CHILDREN` |
| child_code          | VARCHAR(64)  | conditional | Immediate child code for `SPECIFIC_CHILD` |
| comparison_operator | VARCHAR(32)  | NOT NULL | Atomic numeric comparison |
| threshold           | NUMERIC(3,2) | NOT NULL, 0–1 | Comparison threshold |
| score_operation     | VARCHAR(32)  | NOT NULL | `SET`, `ADD`, or `SUBTRACT` |
| operation_value     | NUMERIC(3,2) | NOT NULL, 0–1 | Effect operand |

Exactly one owner FK is populated. Order is unique per owner, and every owner
FK cascades on deletion. Application validation restricts `child_code` to the
owner's immediate children.

---

### 7. modules

Represents modules within dimensions. Modules group related practices.

**Table Name:** `modules`

| Column            | Type         | Constraints           | Description                      |
| ----------------- | ------------ | --------------------- | -------------------------------- |
| id                | BIGSERIAL    | PRIMARY KEY           | Auto-incrementing module ID      |
| code              | VARCHAR(255) | NOT NULL              | Module code (e.g., "PM1")        |
| name              | VARCHAR(255) | NOT NULL              | Module name                      |
| visible           | BOOLEAN      | NOT NULL, DEFAULT TRUE | Include module in assessments and evaluation for this version |
| mandatory_badge   | BOOLEAN      | NOT NULL, DEFAULT FALSE | Informational Mandatory label for model editors |
| description       | TEXT         |                       | Module description               |
| label_type        | VARCHAR(255) |                       | Evaluative label type            |
| weight            | DOUBLE       | NOT NULL, DEFAULT 1.0 | Weight factor for aggregation    |
| aggregation_rule  | VARCHAR(32)  | NOT NULL, DEFAULT `WEIGHTED_AVERAGE` | Practices → module rule |
| dimension_id      | BIGINT       | FOREIGN KEY           | Reference to dimensions          |
| created_at        | TIMESTAMP    | NOT NULL              | Creation timestamp               |
| updated_at        | TIMESTAMP    |                       | Last update timestamp            |

**Foreign Keys:**

- `dimension_id` → `dimensions(id)` ON DELETE CASCADE

---

Modules also own the ordered `module_prerequisites` collection:

| Column | Type | Constraints | Description |
|---|---|---|---|
| module_id | BIGINT | FK → modules(id), ON DELETE CASCADE | Dependent module in this version |
| prerequisite_order | INTEGER | Composite PK with module_id | Order in the prerequisite list |
| prerequisite_module_code | VARCHAR(64) | NOT NULL; UNIQUE with module_id | Code of an earlier module in the same dimension |

The model service validates target scope, order, uniqueness and visibility.
References use sibling public codes. Version creation copies
the configuration into the new version's module rows.

Modules also own `module_corequisites` and `module_mutex`. Both have the same
ordered collection structure:

| Column | Type | Constraints | Description |
|---|---|---|---|
| module_id | BIGINT | FK → modules(id), ON DELETE CASCADE | Owning module in this version |
| relationship_order | INTEGER | Composite PK with module_id | Array order |
| related_module_code | VARCHAR(64) | NOT NULL; UNIQUE with module_id | Other sibling module's public code |

The model service stores reciprocal edges and validates scope, visibility and
conflicts across prerequisite/co-requisite paths. Co-requisites form visibility
groups; mutex remains pairwise. These collections are copied into each new model
version; existing versions and their assessments retain their configurations.

Informational notes are stored in `module_reinforcement_badges` and
`module_substitution_badges`. Each table has `module_id` (FK → modules(id),
ON DELETE CASCADE), `badge_order` (INTEGER) and `target_module_code` (VARCHAR(64),
NOT NULL), with composite primary key `(module_id, badge_order)`. Targets are
editor notes rather than enforced relationships. Neither these collections nor
`mandatory_badge` participate in visibility or evaluation rules.

### 8. practices

Represents practices within modules. Practices contain questions.

**Table Name:** `practices`

| Column              | Type         | Constraints           | Description                      |
| ------------------- | ------------ | --------------------- | -------------------------------- |
| id                  | BIGSERIAL    | PRIMARY KEY           | Auto-incrementing practice ID    |
| name                | VARCHAR(255) | NOT NULL              | Practice name                    |
| description         | TEXT         |                       | Practice description             |
| classification_type | VARCHAR(255) |                       | Classification type              |
| weight              | INTEGER      | NOT NULL, DEFAULT 1   | Weight for scoring               |
| aggregation_rule    | VARCHAR(32)  | NOT NULL, DEFAULT `WEIGHTED_AVERAGE` | Questions → practice rule |
| requires_evidence | BOOLEAN | NOT NULL, DEFAULT false | Requires evidence when any child question is visible |
| module_id           | BIGINT       | FOREIGN KEY           | Reference to modules             |
| created_at          | TIMESTAMP    | NOT NULL              | Creation timestamp               |
| updated_at          | TIMESTAMP    |                       | Last update timestamp            |

**Foreign Keys:**

- `module_id` → `modules(id)` ON DELETE CASCADE

---

### 9. questions

Individual assessment questions within practices.

**Table Name:** `questions`

| Column                 | Type         | Constraints           | Description                               |
| ---------------------- | ------------ | --------------------- | ----------------------------------------- |
| id                     | BIGSERIAL    | PRIMARY KEY           | Auto-incrementing question ID             |
| weight                 | INTEGER      | NOT NULL, DEFAULT 1   | Question weight for scoring               |
| text                   | TEXT         | NOT NULL              | Question text                             |
| type                   | VARCHAR(50)  | NOT NULL              | Question type                             |
| help                   | TEXT         |                       | Help text for the question                |
| depends_on_question_id | VARCHAR(255) |                       | Reference to parent question for dependencies |
| required               | BOOLEAN      | NOT NULL, DEFAULT false | Whether this question must be answered    |
| boolean_correct_answer | BOOLEAN      | NOT NULL, DEFAULT true | Boolean answer receiving normalized score 1 |
| choice_options         | TEXT         |                       | JSON multiple-choice labels and normalized scores |
| selection_options      | TEXT         | Required when type is `multiple_selection` | JSON Multiple Selection labels and cumulative raw values; added by V37 |
| scale_point_count      | INTEGER      | NOT NULL, DEFAULT 5, CHECK 2–100 | Number of Scale response points |
| scale_min_label        | VARCHAR(50)  |                       | Optional tag for point 1 |
| scale_max_label        | VARCHAR(50)  |                       | Optional tag for the highest point |
| scale_high_point_is_maximum | BOOLEAN | NOT NULL, DEFAULT true | Whether the highest point normalizes to 1 |
| range_min              | INTEGER      | NOT NULL, DEFAULT 0   | Inclusive Numeric/Percentage lower bound |
| range_max              | INTEGER      | NOT NULL, DEFAULT 100 | Inclusive Numeric/Percentage upper bound |
| range_high_value_is_maximum | BOOLEAN | NOT NULL, DEFAULT true | Whether the upper bound normalizes to 1 |
| practice_id            | BIGINT       | FOREIGN KEY           | Reference to practices                    |
| created_at             | TIMESTAMP    | NOT NULL              | Creation timestamp                        |
| updated_at             | TIMESTAMP    |                       | Last update timestamp                     |

**Foreign Keys:**

- `practice_id` → `practices(id)` ON DELETE CASCADE

**Question Types:**

- `boolean` - Yes/No questions; the configured correct answer scores 1 and the other scores 0 internally
- `likert` - independently sized Scale questions normalized linearly to 0–1 in the configured direction
- `multiple_choice` - One configured option; its score is already normalized to 0–1
- `multiple_selection` - Select all applicable options; selected raw values are summed and divided by the total available raw value
- `open_answer` - Free text excluded from automatic scoring; evaluator level 1–N normalizes to 0–1 before aggregation
- `numeric` - Integer within configured inclusive bounds, normalized to 0–1
- `percentage` - Integer within configured inclusive bounds, normalized to 0–1

For `multiple_selection`, `selection_options` stores a JSON array of objects with
`label` and `rawValue`, exposed as `choices` in the model API. Service validation
requires 1–100 options, nonblank labels, finite non-negative raw values, and a
finite positive total. Migration V37 adds this column and the
`questions_multiple_selection_options_required` check, which requires a non-null
configuration for this type. Responses are stored in `question_evaluations`, not
in the question configuration.

---

### 10. campaigns

Stores an organization campaign or retained legacy archive pinned to one exact maturity-model version. Eligible accounts may create campaigns; management belongs to the current manager, with reviewed succession and immutable original creator attribution.

| Column              | Type         | Constraints           | Description |
| ------------------- | ------------ | --------------------- | ----------- |
| id                  | BIGSERIAL    | PRIMARY KEY           | Campaign ID |
| name                | VARCHAR(150) | NOT NULL, nonblank    | Display name |
| ends_at             | TIMESTAMPTZ  | NOT NULL              | Exact campaign expiry instant; extensions only |
| kind                | VARCHAR(24)  | NOT NULL              | ORGANIZATION or LEGACY_ARCHIVE |
| mode                | VARCHAR(24)  | NOT NULL              | Internal source provenance; new live campaigns use SHARED_ORGANIZATION |
| management_revision | BIGINT       | NOT NULL, >= 0        | V71 revision fence, advanced for settings and roster mutations |
| finalized_at        | TIMESTAMPTZ  | Nullable              | Explicit finalization, distinct from deadline |
| finalizer_user_id_snapshot / finalizer_name_snapshot | BIGINT / TEXT | Nullable until finalized | Historical finalizer identity |
| frozen_summary      | JSONB        | schemaVersion=1       | Immutable archive/final roster and administrative result snapshot |
| maturity_model_id   | BIGINT       | FOREIGN KEY, NOT NULL | Exact maturity-model version |
| created_by_user_id  | BIGINT       | FOREIGN KEY, NOT NULL | Current manager; original creator snapshots remain immutable |
| created_at          | TIMESTAMPTZ  | NOT NULL              | Creation instant |
| updated_at          | TIMESTAMPTZ  | NOT NULL              | Last update instant |

`ends_at` must be later than `created_at`. The exact model is retained; reviewed account deletion transfers management before deleting the live manager. V72 replaces V64 configuration guards so final/archive settings and stored summaries are immutable, while manager succession remains permitted. Deadline/profile/roster mutations require the current management revision. Cleanup is never automatic.

---

### 11. campaign_participants

Stores stable organization assignments and raw legacy archive provenance. Each live campaign/organization has at most one assignment and retained assessment. Reinvitation increments the round and restores that same assessment only after a fresh decision; historical legacy rows are never merged.

| Column                | Type         | Constraints           | Description |
| --------------------- | ------------ | --------------------- | ----------- |
| id                    | BIGSERIAL    | PRIMARY KEY           | Participant ID |
| campaign_id           | BIGINT       | FOREIGN KEY, NOT NULL | Owning campaign |
| email                 | VARCHAR(255) | Nullable, trimmed     | Individual target email; null for organization targets |
| organization_id       | BIGINT       | FOREIGN KEY, nullable | Organization target; mutually exclusive with email |
| invitation_status     | VARCHAR(16)  | NOT NULL              | PENDING, ACCEPTED, DECLINED, REVOKED, EXPIRED or ACCOUNT_REJECTED |
| resolved_at           | TIMESTAMPTZ  | Nullable              | Invitation decision instant |
| user_id               | BIGINT       | FOREIGN KEY, nullable | Live acceptor relation, ON DELETE SET NULL; immutable acceptor snapshots survive |
| included              | BOOLEAN      | NOT NULL, default true | Reporting inclusion; independent of invitation/status/closure |
| invitation_round / accepted_round | INTEGER | Positive current round / nullable accepted round | Current-round decisions fence restoration |
| removed_at / removed_by_user_id_snapshot / removed_by_name_snapshot | TIMESTAMPTZ / BIGINT / TEXT | Nullable | Historical removal attribution |
| historical_organization_id / historical_organization_name | BIGINT / TEXT | Nullable snapshots | Archive attribution from assessed organization or immutable bound account |
| historical_target_unresolved | BOOLEAN | NOT NULL | Unknown legacy recipient organization; never inferred from later email |
| cleaned_at | TIMESTAMPTZ | Nullable | Reviewed excluded-work cleanup tombstone |
| revoked_at            | TIMESTAMPTZ  |                       | Optional invitation revocation |
| created_at            | TIMESTAMPTZ  | NOT NULL              | Creation instant |
| updated_at            | TIMESTAMPTZ  | NOT NULL              | Last update instant |

Historical emails remain private source provenance. The unique live organization-target index does not constrain separate legacy entries with null live organization targets. V72 removes the old `(campaign_id,user_id)` acceptor uniqueness; an acceptor is attribution, not target identity. Registration never claims archived email invitations. Frozen identity validation runs before attribution capture (`campaign_00_assignment_identity`), preventing rebinding of unresolved archives.

V72 adds `campaign_participation_history` (immutable assignment/round events and one terminal decision per round), `campaign_review_operations` (actor-bound preview/digest/expiry, UUID replay key and immutable completed outcome), and `campaign_file_cleanup` (committed operation/path, PENDING/FAILED/BLOCKED/COMPLETED state, attempts and retry diagnostics). These journals retain historical numeric IDs without live-user foreign keys. Safe cleanup removes excluded assessment dependencies, retaining target/journals and frozen results; included and archived targets cannot acquire cleanup timestamps.

See the [campaign API](backend/docs/api/reference/campaigns.md), [identity map](docs/campaign-identity-map.md) and [V72 operations handoff](backend/docs/operations/organization-campaigns.md).

---

### 12. assessments

Stores saved drafts and submitted maturity assessments.

**Table Name:** `assessments`

| Column                   | Type         | Constraints            | Description                          |
| ------------------------ | ------------ | ---------------------- | ------------------------------------ |
| id                       | BIGSERIAL    | PRIMARY KEY            | Auto-incrementing assessment ID      |
| overall_average          | DOUBLE       | NOT NULL               | Overall maturity score (1.0-5.0)     |
| overall_percentage_score | DOUBLE       |                        | Normalized 0-100 score               |
| overall_maturity_level   | VARCHAR(255) | NOT NULL               | Overall maturity level name          |
| is_completed             | BOOLEAN      | NOT NULL, DEFAULT true | Assessment completion status         |
| status                   | VARCHAR(50)  | NOT NULL               | `DRAFT`, `PENDING_REVIEW`, `CHANGES_REQUESTED`, or `COMPLETED` |
| user_id                  | BIGINT       | FOREIGN KEY, NOT NULL   | Authenticated respondent account, including campaign assessments |
| campaign_id              | BIGINT       | FOREIGN KEY            | Campaign context for invited respondents |
| campaign_participant_id  | BIGINT       | FOREIGN KEY, UNIQUE    | Campaign membership; at most one assessment per membership |
| maturity_model_id        | BIGINT       | FOREIGN KEY            | Reference to the maturity model used |
| evaluator_insight        | TEXT         |                        | Overall curator guidance             |
| created_at               | TIMESTAMP    | NOT NULL               | Creation timestamp                   |
| updated_at               | TIMESTAMP    | NOT NULL               | Last lifecycle/content update        |

**Foreign Keys:**

- `user_id` → `users(id)`
- `maturity_model_id` → `maturity_models(id)` ON DELETE RESTRICT
- `(campaign_id, maturity_model_id)` → `campaigns(id, maturity_model_id)` ON DELETE RESTRICT
- `(campaign_participant_id, campaign_id)` → `campaign_participants(id, campaign_id)` ON DELETE RESTRICT

Every assessment retains its creator `user_id`. Campaign assessments additionally require both campaign columns. Composite foreign keys prevent campaign/model, campaign/assignment and assignment/creator mismatches; shared campaign creators are receiving organization administrators.

---

### 13. question_evaluations

Stores the respondent response, immutable submitted score, and optional curator
review for one assessment/question pair.

| Column                   | Type         | Constraints                       | Description |
| ------------------------ | ------------ | --------------------------------- | ----------- |
| id                       | BIGSERIAL    | PRIMARY KEY                       | Row ID |
| assessment_id            | BIGINT       | FOREIGN KEY, NOT NULL             | Owning assessment |
| question_id              | BIGINT       | FOREIGN KEY, NOT NULL             | Canonical question relationship |
| response_key             | VARCHAR(500) | NOT NULL                          | Client correlation key |
| response                 | JSONB        |                                   | Number, string, boolean, or Multiple Selection option-index array |
| initial_score            | DOUBLE       |                                   | Automated score frozen at submission; objective question types use normalized 0–1 |
| respondent_justification | TEXT         |                                   | Optional respondent explanation |
| validation_status        | VARCHAR(20)  |                                   | `ACCEPTED`, `ADJUSTED`, or `FLAGGED` after review |
| manual_score             | DOUBLE       |                                   | Optional curator override; objective question types use normalized 0–1 |
| reviewer_note            | TEXT         |                                   | Optional curator note |
| created_at               | TIMESTAMP    | NOT NULL                          | Creation timestamp |
| updated_at               | TIMESTAMP    |                                   | Last update timestamp |

The table is unique by both `(assessment_id, response_key)` and
`(assessment_id, question_id)`. Response and review fields are nullable during
correction workflows. Evidence belongs to practices and does not create question
review obligations.

For Multiple Selection, `response` contains unique zero-based indexes into the
question's configured options. `[]` explicitly answers “none apply” and scores
zero; an omitted answer is unanswered. `initial_score` stores the selected
raw-value sum divided by the total raw value of all options. An adjusted
`manual_score` must be a finite number in 0–1.

---

### 14. dimension_results

Stores per-dimension results for each assessment.

**Table Name:** `dimension_results`

| Column         | Type         | Constraints           | Description                        |
| -------------- | ------------ | --------------------- | ---------------------------------- |
| id             | BIGSERIAL    | PRIMARY KEY           | Auto-incrementing result ID        |
| dimension_id   | VARCHAR(255) | NOT NULL              | Dimension identifier               |
| dimension_name | VARCHAR(255) | NOT NULL              | Dimension name (denormalized)      |
| average_score  | DOUBLE       | NOT NULL              | Dimension average score (1.0-5.0)  |
| maturity_level | VARCHAR(255) | NOT NULL              | Dimension maturity level name      |
| maturity_level_number | INTEGER | nullable for historic rows | Numeric mapped level used for overall aggregation |
| responses      | TEXT         |                       | JSON string of dimension responses |
| assessment_id  | BIGINT       | FOREIGN KEY, NOT NULL | Reference to assessments           |

**Foreign Keys:**

- `assessment_id` → `assessments(id)` ON DELETE CASCADE

---

### 15. evidence

Stores file, HTTPS-link, and text evidence linked to assessments and practices.

**Table Name:** `evidence`

| Column              | Type         | Constraints           | Description                     |
| ------------------- | ------------ | --------------------- | ------------------------------- |
| id                  | BIGSERIAL    | PRIMARY KEY           | Auto-incrementing evidence ID   |
| assessment_id       | BIGINT       | FOREIGN KEY, NOT NULL | Reference to assessments        |
| practice_id         | BIGINT       | FOREIGN KEY, NOT NULL | Reference to practices          |
| evidence_type       | VARCHAR(20)  |                       | `FILE`, `URL`, or `TEXT`         |
| description         | TEXT         |                       | Optional file/link description; required text for notes |
| external_url        | VARCHAR(1000)|                       | URL evidence target             |
| file_name           | VARCHAR(255) |                       | Original file name              |
| file_path           | VARCHAR(500) |                       | Storage path on server          |
| file_size           | BIGINT       |                       | File size in bytes              |
| file_type           | VARCHAR(100) |                       | MIME type of file               |
| uploaded_by_user_id | BIGINT       | FOREIGN KEY, NOT NULL | Authenticated uploader, including campaign respondents |
| uploaded_at         | TIMESTAMP    | NOT NULL              | Upload timestamp                |

**Foreign Keys:**

- `assessment_id` → `assessments(id)`
- `practice_id` → `practices(id)` ON DELETE RESTRICT
- `uploaded_by_user_id` → `users(id)`

Indexed by `(assessment_id, practice_id)`. V38 moves every evidence row to its
question’s parent practice and ORs child requirements into `practices.requires_evidence`.
IDs, metadata, upload ownership, timestamps and file paths are preserved.
Evidence-only questions without assessment references are removed; referenced
ones abort the migration. See [V38 deployment notes](backend/docs/migrations/practice-evidence.md).

V43 associates campaign memberships with authenticated user accounts. The
uploader is the user who owns the assessment or campaign membership.

#### evidence_question_references

Optional question references for practice-owned evidence (Flyway V44).

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| evidence_id | BIGINT | Composite primary key, foreign key | Evidence item |
| question_id | BIGINT | Composite primary key, foreign key | Referenced question |

- Primary key: `(evidence_id, question_id)`; additional index on `question_id`.
- `evidence_id` → `evidence(id)` ON DELETE CASCADE.
- `question_id` → `questions(id)` ON DELETE RESTRICT.
- The service enforces that references belong to the evidence practice in the
  assessment's exact model version. References may target unanswered or inactive
  questions and have no effect on scoring or practice evidence requirements.
- Historical evidence has no inferred links. Files and evidence metadata remain
  unchanged. There is no cascade from this relation into questions.

---

## Relationships Summary

### One-to-Many Relationships

1. **User → Assessments** (`assessments.user_id` → `users.id`)
2. **User → RefreshTokens** (`refresh_tokens.user_id` → `users.id`, CASCADE)
3. **User → Campaigns** (`campaigns.created_by_user_id` → `users.id`, RESTRICT)
4. **MaturityModel → Campaigns** (`campaigns.maturity_model_id` → `maturity_models.id`, RESTRICT)
5. **Campaign → Participants** (`campaign_participants.campaign_id` → `campaigns.id`, CASCADE)
6. **CampaignParticipant → Assessment** (`assessments.campaign_participant_id`, UNIQUE, RESTRICT)
7. **Domain → MaturityModels** (`maturity_models.domain_id` → `domains.id`)
8. **MaturityModel → MaturityLevels** (`maturity_levels.maturity_model_id` → `maturity_models.id`, CASCADE)
9. **MaturityModel → Dimensions** (`dimensions.maturity_model_id` → `maturity_models.id`, CASCADE)
10. **Dimension → Modules** (`modules.dimension_id` → `dimensions.id`, CASCADE)
11. **Module → Practices** (`practices.module_id` → `modules.id`, CASCADE)
12. **Practice → Questions** (`questions.practice_id` → `practices.id`, CASCADE)
13. **Dimension → GatingRules** (`gating_rules.dimension_id` → `dimensions.id`, CASCADE)
14. **Module → GatingRules** (`gating_rules.module_id` → `modules.id`, CASCADE)
15. **Practice → GatingRules** (`gating_rules.practice_id` → `practices.id`, CASCADE)
16. **Assessment → DimensionResults** (`dimension_results.assessment_id` → `assessments.id`, CASCADE)
17. **Assessment → Evidence** (`evidence.assessment_id` → `assessments.id`, CASCADE)

### Cascade Deletion Behavior

```
DELETE maturity_model
  ↓ CASCADE
  ├─ DELETE maturity_levels
  └─ DELETE dimensions
       ↓ CASCADE
       └─ DELETE modules
            ↓ CASCADE
            └─ DELETE practices
                 ↓ CASCADE
                 └─ DELETE questions

DELETE assessment
  ↓ CASCADE
  ├─ DELETE dimension_results
  └─ DELETE evidence

DELETE campaign
  ↓ CASCADE when no assessment exists
  └─ DELETE campaign_participants
  ↓ RESTRICT when an assessment references the campaign/participant

DELETE user or maturity_model
  ↓ RESTRICT when referenced by a campaign
```

---

## Backup and Maintenance

### Backup Database

```bash
# Full database backup
pg_dump -U postgres -d maturity-db -F c -f maturity-db-backup.dump

# SQL format backup
pg_dump -U postgres -d maturity-db > maturity-db-backup.sql
```

### Restore Database

```bash
# From custom format
pg_restore -U postgres -d maturity-db maturity-db-backup.dump

# From SQL format
psql -U postgres -d maturity-db < maturity-db-backup.sql
```

---

## Migration Considerations

### Moving to Production

1. **Change DDL Strategy** - Disable `hibernate.ddl-auto`, use Flyway or Liquibase
2. **Add Production Indexes** - Implement all recommended indexes
3. **Enable Connection Pooling** - Configure HikariCP settings
4. **Set Up Backups** - Regular automated backups
5. **Configure File Storage** - External storage for evidence files (S3, etc.)

### Child-state gating (V55)

`practices`, `modules`, and `dimensions` have `child_state_gating_rules` JSONB,
NOT NULL, default `[]`, constrained to a JSON array. Each object has `quantifier`,
`state` and `effect`. Assessment snapshots and dimension `score_state` can now
contain `flagForReview`, retaining scores and normal aggregation participation.

### Conditional gating (V56)

`practices`, `modules`, and `dimensions` have `conditional_gating_rules` JSONB,
NOT NULL, default `[]`, constrained to a JSON array. The versioned condition
schema and full-path reference/type validation are enforced on model writes.
These rules coexist with completion thresholds and child-state rules.

### Target profiles (V60)

`maturity_models.target_profiles` is nullable JSONB holding the version-1 profiling
questions, tree destinations, and profile requirements. Scores use 0–1, element
references use version-local codes, and optional expected levels use the model's
scale. Model writes validate the tree and references. See the
[model contract](backend/docs/api/reference/maturity-models.md#target-profiles).

`assessments.profiling` is nullable JSONB containing `complete`, the question-ID to
option-ID answer map, and the server-resolved profile ID/name (nullable for no
match). Drafts retain partial paths; submission locks profiling and reset clears it.

`assessments.target_profile_comparison` is nullable JSONB containing `MET`,
`NOT_MET`, or `NOT_EVALUATED`, a reason, profile identity, and requirement results.
It is saved with final scoring snapshots. Missing/withheld/review-flagged required
scores retain null actuals; any failed target takes precedence. See the
[assessment contract](backend/docs/api/reference/assessments.md#assessment-profiling-and-target-comparison).

V60 adds these columns without backfilling or changing historical results.
Standalone profiling identities belong to an immutable model version. V65 supersedes
the earlier campaign profiling behavior: both campaign modes inherit campaign-owned
profile snapshots; campaign respondents cannot replace them with local profiling answers.

## Organizations and membership (V61)

`organizations` has a stable BIGINT `id`, required display `name`, and unique stored
generated `normalized_name = lower(btrim(name))`. Users now have required immutable
`organization_id` (FK with delete restriction), `organization_access`
(`REQUESTED`/`ACTIVE`/`DENIED`/`REVOKED`), `organization_administrator`,
`organization_founder` (pending founder activation only), and free-text
`informative_role` (VARCHAR 255). `normalized_email` is a stored generated unique
trimmed/case-folded key; original migrated email values are preserved.

`organization_invitations` retains ID, organization FK, normalized email, unique
SHA-256 `token_hash`, status, creation/expiry/resolution timestamps. A partial unique
index prevents multiple pending invitations to an email in one organization. Only
a freshly issued response returns the secret-bearing registration URL.

V61 generates organizations from existing names, gives all existing approved
accounts active administrator access, and keeps pending accounts pending/requested.
It never combines assessment instances or resets campaign data. Missing names and
groups without approved members stop the upgrade for reconciliation. A database
trigger rejects affiliation updates on migrated installations. Organization names
in profile responses are derived; legacy `organization_name` is retained as provenance.

Campaign `user_id` becomes nullable for an unclaimed email invitation. Claimed
memberships retain existing user/assessment composite constraints, and assessment
ownership remains required. See the [release procedure](backend/docs/operations/organizations-release.md)
and [API contracts](backend/docs/api/reference/organizations.md).

## Shared assessments (V62)

`assessments` adds `shared` (BOOLEAN, false for all existing records), required
`assessed_organization_id` (FK to organizations), `metadata_revision` (BIGINT),
optional `name` (VARCHAR 255) and `context` (TEXT). The organization backfill derives
from each existing owner's V61 affiliation; creator/respondent `user_id`, campaign
associations, lifecycle, content and IDs remain intact. Several same-model shared
instances are valid; personal by-model draft discovery explicitly excludes them.

`assessment_collaboration_grants` retains assessment FK, exactly one target
organization FK or normalized email, status, creation/expiry and accepting account.
Accepted individual grants are bound to `accepted_by` account ID, so later email
reuse cannot transfer access. Organization acceptance grants assessment-scoped
reading to its authorized members; `accepted_by` records the accepting administrator.
Pending expiry does not expire already accepted grants. Distinct grants remain
independent on revocation. Indexed account/organization lookups support discovery.

`assessment_module_assignments` links assessment, module and user with a unique
triple. Assignment never substitutes for a read grant. `assessment_practice_sessions`
has one row per assessment/practice, persistent BIGINT revision, optional editor
FK, token and expiry. The editor has a unique constraint across all rows, including
other assessments. Closing a session nulls editor/token/expiry and retains revision;
new random tokens fence expired/revoked clients. A check requires all three lease
fields together or none. Practice and user foreign keys restrict deletion; new
collaboration rows cascade when their assessment is removed by database maintenance.
Shared deletion/reset is excluded from application APIs.

`assessment_logs` adds immutable actor-organization, assessed-organization and
campaign ID snapshots; V62 backfills existing events without changing actors or
content. Answer/evidence audit now records actual contributors rather than treating
the creator as every editor. Heartbeats are not logged.

See the [API](backend/docs/api/reference/shared-assessments.md),
[release procedure](backend/docs/operations/shared-assessments-release.md) and
[execution contract](docs/plans/shared-assessments-execution.md).


## Campaign assignments and reporting V64

V64 preserves existing campaign/participant/assessment/evidence/audit IDs. Existing campaigns become individual and separate same-organization respondents stay separate. Each assignment has an individual email or an organization target. Unique campaign/email, campaign/user and campaign/organization constraints prevent duplicate targets; the retained unique assessment/participant key prevents duplicate launches.

`campaign_invitation_recipients(assignment_id,email)` stores the unique normalized campaign delivery recipients for people counts, with a cascading assignment foreign key. Existing individual recipients are backfilled in place. Reporting keeps requested assignments, participating organizations and unique people separate; shared results contribute once without employee weighting. Final-result summaries contain no response content.

Triggers enforce fixed campaign mode/model, extensions-only deadlines, immutable assignment targets/account binding, and assessment/assignment shared-mode and assessed-organization consistency. Existing assessments cannot be attached or moved between campaigns. Pending invitation expiry follows the current deadline; stored accepted/declined/revoked decisions remain separate from lifecycle state.

The existing practice-session table serves campaign shared work. Draft leases expire at or before the campaign deadline; cleanup clears retained expired tokens, and extension cannot revive them. Returned work remains editable with the same assignments and correction rules. See [campaign API contracts](backend/docs/api/reference/campaigns.md) and the [V64 release procedure](backend/docs/operations/campaign-assignments-release.md).


## Campaign target profile snapshots V65

`campaigns.target_profile` and `assessments.target_profile` are nullable JSONB snapshots of a single `TargetProfile` definition; `campaigns.profile_revision` is a non-null bigint defaulting to zero. Creator updates atomically propagate to draft assessments and new assignments, while model-version profile configuration remains unchanged. Profile updates freeze at first campaign submission. No existing IDs, content or stored results are rewritten.

Missing profiles are optional for submission with explicit acknowledgement. Assessment lifecycle/scoring persist normally; result DTOs omit target comparisons without an actual profile. Both campaign modes now use inherited campaign profiles for final comparisons.


## Retained account rejection V66

`users.approval_status` includes `REJECTED`. `rejected_at` and `rejected_by_user_id`
retain the decision time and administrator ID snapshot. Rejected users keep their
primary key, unique normalized email, fixed organization and contribution links.
A database trigger prevents ordinary deletion (V71 permits an explicitly reviewed executing deletion operation), email edits, decision alteration or
implicit reactivation. Application rejection also increments the credential version
and deletes persisted refresh tokens. Audit attribution is not reassigned to a
shared ghost identity.

`campaign_participants.recipient_rejected` is a non-null boolean defaulting to
false. Rejection marks personal targets and changes pending invitation status to
`ACCOUNT_REJECTED`; earlier resolved decisions and assessment identity remain.
Email-only requests can make their first account binding to the retained rejected
user, while V64 still forbids clearing/replacing an established binding. Invitation
recipients remain for historical unique-person counts. Campaign DTOs expose a
rejected-recipient label with null email; this does not erase internal provenance.
Pending personal collaboration and organization invitations also support
`ACCOUNT_REJECTED`. Organization targets are unaffected by individual rejection.

A transaction-scoped PostgreSQL advisory barrier permits concurrent invitation
writers and excludes them during rejection. Writers acquire the shared barrier
before row locks; rejection acquires the exclusive barrier before organization and
user locks. Delayed email delivery rechecks rejection under the shared barrier in
a new transaction. No existing IDs or completed results are rewritten by V66.


Personal invitation recipient identity is fixed once known. V66 adds nullable
`recipient_user_id` to collaboration and organization invitations, separately from
the account that accepted a grant. Known recipients bind at issuance; registration
binds outstanding email-only personal requests atomically before other invitation
writers resume. First binding is allowed; database triggers reject detachment or
replacement. Accepted grants retain their existing acceptance identity.

Registration uses the exclusive identity barrier so it cannot miss concurrently
issued email-only requests. An email edit/removal closes legacy unbound pending
invitations addressed to the old email; a replacement account cannot rediscover
those closed invitations by email. No historical owner is inferred by migration
from an email alone. Invitations to genuinely unknown recipients remain supported.

### Organization ownership foundation (V68; plan 01)

`assessments.assessed_organization_id` is the authoritative owner. Nullable live creator/uploader/acceptor references use `ON DELETE SET NULL`; immutable identity/name/email/organization snapshots preserve attribution. Evidence remains assessment owned. Known organization/collaboration invitation recipient and acceptor IDs are historical numeric identities without live-user FKs; identity-binding triggers remain. Campaign managers remain required live accounts, and practice sessions must be explicitly closed before deletion.

V68 adds organization closure fields, assignment mode/collaboration revision, original campaign/model creator snapshots, and operation/review-preview envelopes. It removes the assessment/participant composite creator dependency without changing assessment IDs, lifecycle, answers, scores or file paths. Rejected-account protection and normalized organization-name uniqueness remain. Existing shared work retains strict editing during expansion; plan 03's C1 supplies final strict/open mode defaults.

This migration is recorded in the [foundation runbook](backend/docs/operations/organization-platform-update-foundation.md). It was tested only on disposable databases. Applying it to application data and deploying matching application versions remain separate coordinated release steps.

### Organization assessment workflow (V69; plan 02)

`V69__organization_assessment_workflow.sql` is the direct-assessment portion of the coordinated cutover; it has been tested only on disposable databases. It writes `assessment_name_migration_map(assessment_id_snapshot, organization_id_snapshot, previous_name, assigned_name, migrated_at)` for every direct assessment. Ascending IDs keep the first valid normalized name, reserve all later valid names before generation, and resolve generated-name collisions deterministically within 255 characters.

`assessments_direct_name_required` rejects blank/null direct names. Partial unique index `assessments_direct_org_name(assessed_organization_id, lower(btrim(name))) WHERE campaign_id IS NULL` enforces creation/rename conflicts across lifecycle history. `ux_assessments_user_model_draft` is removed with no replacement model/version draft limit. Direct individual rows become `shared=true` with open assignments while IDs, lifecycle, dates, scores, profiling, evidence, evaluation and audit attribution remain unchanged. Existing strict shared modes are preserved for plan 03; old lease tokens are fenced without resetting practice revisions. Campaign flags are untouched until plan 05's archive-aware conversion.

Creation uses V68's `platform_operation_records` with canonical route `/api/v1/assessments/organization`, organization target, immutable actor ID, UUID key, SHA-256 request digest and result assessment ID. Both compatibility/canonical endpoints share that scope; response credentials/leases/permissions are never cached there. The record and assessment/audit changes commit atomically. No application-database migration or deployment is implied by these source changes.


## Optional module collaboration V70

V70 follows V68/V69. `module_assignments_enabled` and `collaboration_revision` remain explicit assessment columns. Existing shared work with configured assignments remains strict; previously unassigned work and converted individual work are open. All previous leases are closed without resetting practice revisions. Runtime mode changes never infer mode from assignment rows.

`assessment_module_contributors` has primary key `(assessment_id,module_id,actor_user_id_snapshot)`, assessment/module FKs, actor name/organization snapshots, `first_contributed_at`, `last_contributed_at`, and `source` (`LIVE`/`AUDIT_BACKFILL`). The primary-key index supports assessment/module reads; actor IDs intentionally have no user FK. Rows survive account deletion. Live reads join by immutable ID for current names, falling back to snapshots after deletion; no email is exposed. Plan 05 can use `ModuleContributionService.count(assessmentId)` for distinct saved contributors.

`assessment_module_contribution_gaps` has primary key `(assessment_id,module_id)` and records incomplete historical authorship without inventing a person. The V70 backfill includes consumed/consolidated events with their original timestamps. Question practice/module mapping and retained evidence snapshots provide the module; no assignee, creator or email matching supplies authorship. Both tables retain assessment/module identity. Live projection upserts share the content/audit transaction, exclude no-op snapshots and evaluator events, and keep min/max contribution times. Contribution rows never participate in authorization.

Mode transitions audit the previous mode/assignment set, close sessions and clear active assignments. Complete module-assignee changes record previous/next IDs and increment collaboration revision. Same-state requests with the current revision do not clear assignments. V70 is source implementation and disposable rehearsal evidence, not application migration/deployment approval; see the [operations handoff](backend/docs/operations/module-collaboration.md).


## Reviewed deletion and campaign succession V71

`account_deletion_operations` persists actor identity/name/email snapshots, target/organization IDs, immutable reviewed impact/digest/expiry, a unique actor/operation UUID key, request digest, executing transaction ID, completion timestamp and result. `account_deletion_targets(operation_id,user_id_snapshot)` records the full reviewed set with no live-user FK. `campaign_manager_changes` records campaign/old/new manager/actor snapshots under the operation. Completed records and target/manager history cannot be edited or deleted; target insertion requires a preview-state operation. There is no automatic expiration cleanup of these audit records.

V71 replaces V66's rejected-account trigger with transaction-scoped authorization: deletion of a rejected row requires a marker matching a persisted executing operation containing that account ID and the current PostgreSQL transaction ID. Email/decision edits remain blocked. The application transitions preview → executing → completed only after locked authority/digest/replacement/closure checks. Failure rolls back marker, journal and all account/manager mutations.

`campaigns.management_revision` is nonnegative, defaults to zero and advances for campaign settings/manager changes and roster changes. Original creator snapshots remain immutable while `created_by_user_id` changes to an eligible live manager. Accepted campaign participation/results stay retained when an acceptor is deleted. Closure metadata uses the reviewed operation UUID already supplied by V68. No assessment/content/evidence/result/contributor row is deleted by V71 or the account-deletion transaction. See the [API](backend/docs/api/reference/account-deletion.md) and [operations handoff](backend/docs/operations/account-deletion-and-organization-closure.md).


## Reviewed member imports (V73)

`member_import_batches` retains UUID/previous-batch links, origin, destination/proposed name, immutable initiator snapshots, revision/status, organization-consent and platform-decision snapshots/times/reason, source SHA-256 and actor/revision-bound acceptance operation key. Statuses are `DRAFT`, `SUBMITTED`, `REJECTED`, `CANCELLED`, `APPLIED`; normalized content and terminal decisions cannot be rewritten. Corrections create linked drafts. A user-state trigger permanently cancels submitted consent on active-administrator loss, preventing demotion/restoration from reviving an old review.

`member_import_rows` is keyed by batch/source row number. It retains normalized name/email/admin request, deterministic action and syntax/identity errors, same-organization expected account/state and resulting account ID snapshot. Historical user IDs have no live-user FK. Existing accounts are unchanged skips.

`member_import_deliveries` retains one durable event per created row with exact account/organization identity, credential version/expiry, AES-GCM ciphertext/key ID, queue/claim/retry/sent metadata and generic failure codes. Terminal delivery states require wiped ciphertext. No plaintext credentials or public upload URLs are stored. `users.member_import_batch_id` and `import_administrator_requested` provide receiving-admin provenance; the request flag grants no authority. See [API](backend/docs/api/reference/member-imports.md) and [operations/key rotation](backend/docs/operations/member-imports.md). V73 is implemented/tested in disposable databases; application migration/deployment remain separate.
