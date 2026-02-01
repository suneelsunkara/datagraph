-- POSTGRESQL Views with CTEs for retail domain

-- View with CTE
CREATE VIEW retail.stores_summary AS
WITH active_stores AS (
    SELECT * FROM retail.stores
    WHERE status = 'active'
),
recent_employees AS (
    SELECT * FROM retail.employees
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.store_id,
    a.name,
    a.status,
    COUNT(r.employee_id) as recent_count
FROM active_stores a
LEFT JOIN recent_employees r ON a.store_id = r.store_id
GROUP BY a.store_id, a.name, a.status;

-- View with subquery
CREATE VIEW retail.above_average_inventory AS
SELECT * FROM retail.inventory
WHERE amount > (
    SELECT AVG(amount) FROM retail.inventory
);

-- Recursive CTE
CREATE VIEW retail.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        store_id,
        name,
        store_id as root_id,
        1 as level
    FROM retail.stores
    WHERE store_id IN (SELECT MIN(store_id) FROM retail.stores)
    
    UNION ALL
    
    SELECT 
        t.store_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM retail.stores t
    JOIN hierarchy_tree ht ON t.store_id = ht.store_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

-- Materialized View
CREATE MATERIALIZED VIEW retail.employees_stats AS
SELECT 
    store_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM retail.employees
GROUP BY store_id;

