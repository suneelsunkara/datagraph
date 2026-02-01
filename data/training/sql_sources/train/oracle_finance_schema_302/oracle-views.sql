-- ORACLE Views with CTEs for finance domain

-- View with CTE
CREATE VIEW finance.accounts_summary AS
WITH active_accounts AS (
    SELECT * FROM finance.accounts
    WHERE status = 'active'
),
recent_customers AS (
    SELECT * FROM finance.customers
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.account_id,
    a.name,
    a.status,
    COUNT(r.customer_id) as recent_count
FROM active_accounts a
LEFT JOIN recent_customers r ON a.account_id = r.account_id
GROUP BY a.account_id, a.name, a.status;

-- View with subquery
CREATE VIEW finance.above_average_transactions AS
SELECT * FROM finance.transactions
WHERE amount > (
    SELECT AVG(amount) FROM finance.transactions
);

-- Recursive CTE
CREATE VIEW finance.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        account_id,
        name,
        account_id as root_id,
        1 as level
    FROM finance.accounts
    WHERE account_id IN (SELECT MIN(account_id) FROM finance.accounts)
    
    UNION ALL
    
    SELECT 
        t.account_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM finance.accounts t
    JOIN hierarchy_tree ht ON t.account_id = ht.account_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

-- Materialized View
CREATE MATERIALIZED VIEW finance.customers_stats AS
SELECT 
    account_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM finance.customers
GROUP BY account_id;

