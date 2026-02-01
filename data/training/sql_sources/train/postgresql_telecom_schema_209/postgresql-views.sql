-- POSTGRESQL Views with CTEs for telecom domain

-- View with CTE
CREATE VIEW telecom.customers_summary AS
WITH active_customers AS (
    SELECT * FROM telecom.customers
    WHERE status = 'active'
),
recent_subscriptions AS (
    SELECT * FROM telecom.subscriptions
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.customer_id,
    a.name,
    a.status,
    COUNT(r.subscription_id) as recent_count
FROM active_customers a
LEFT JOIN recent_subscriptions r ON a.customer_id = r.customer_id
GROUP BY a.customer_id, a.name, a.status;

-- View with subquery
CREATE VIEW telecom.above_average_call_records AS
SELECT * FROM telecom.call_records
WHERE amount > (
    SELECT AVG(amount) FROM telecom.call_records
);

-- Recursive CTE
CREATE VIEW telecom.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        customer_id,
        name,
        customer_id as root_id,
        1 as level
    FROM telecom.customers
    WHERE customer_id IN (SELECT MIN(customer_id) FROM telecom.customers)
    
    UNION ALL
    
    SELECT 
        t.customer_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM telecom.customers t
    JOIN hierarchy_tree ht ON t.customer_id = ht.customer_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

-- Materialized View
CREATE MATERIALIZED VIEW telecom.subscriptions_stats AS
SELECT 
    customer_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM telecom.subscriptions
GROUP BY customer_id;

