-- Read-only release inventory for V61; run against the legacy database BEFORE upgrade.
-- Missing affiliations must be reconciled with the account holder/platform admin.
SELECT id, email, approval_status, organization_name FROM users
WHERE organization_name IS NULL OR btrim(organization_name) = '' ORDER BY id;

-- Exact grouping only. Display variants for human inspection; do not fuzzy-merge.
SELECT lower(btrim(organization_name)) AS normalized_name,
       array_agg(DISTINCT organization_name) AS stored_variants,
       count(*) AS account_count,
       count(*) FILTER (WHERE approval_status = 'APPROVED') AS approved_count,
       array_agg(id ORDER BY id) AS account_ids
FROM users WHERE organization_name IS NOT NULL AND btrim(organization_name) <> ''
GROUP BY lower(btrim(organization_name)) ORDER BY normalized_name;

-- These groups block activation; arrange legitimate administrator succession
-- without automatically approving pending users or fabricating organization names.
SELECT lower(btrim(organization_name)) AS normalized_name, array_agg(id ORDER BY id) AS account_ids
FROM users WHERE organization_name IS NOT NULL AND btrim(organization_name) <> ''
GROUP BY lower(btrim(organization_name))
HAVING count(*) FILTER (WHERE approval_status = 'APPROVED') = 0 ORDER BY normalized_name;

-- Resolve duplicate normalized emails without reassigning account affiliation.
SELECT lower(btrim(email)) AS normalized_email, array_agg(id ORDER BY id) AS account_ids
FROM users GROUP BY lower(btrim(email)) HAVING count(*) > 1;
