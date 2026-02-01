-- ORACLE Views with CTEs for insurance domain

-- View with CTE
CREATE VIEW insurance.policies_summary AS
WITH active_policies AS (
    SELECT * FROM insurance.policies
    WHERE status = 'active'
),
recent_policyholders AS (
    SELECT * FROM insurance.policyholders
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.policie_id,
    a.name,
    a.status,
    COUNT(r.policyholder_id) as recent_count
FROM active_policies a
LEFT JOIN recent_policyholders r ON a.policie_id = r.policie_id
GROUP BY a.policie_id, a.name, a.status;

-- View with subquery
CREATE VIEW insurance.above_average_claims AS
SELECT * FROM insurance.claims
WHERE amount > (
    SELECT AVG(amount) FROM insurance.claims
);

-- Recursive CTE
CREATE VIEW insurance.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        policie_id,
        name,
        policie_id as root_id,
        1 as level
    FROM insurance.policies
    WHERE policie_id IN (SELECT MIN(policie_id) FROM insurance.policies)
    
    UNION ALL
    
    SELECT 
        t.policie_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM insurance.policies t
    JOIN hierarchy_tree ht ON t.policie_id = ht.policie_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

-- Materialized View
CREATE MATERIALIZED VIEW insurance.policyholders_stats AS
SELECT 
    policie_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM insurance.policyholders
GROUP BY policie_id;

