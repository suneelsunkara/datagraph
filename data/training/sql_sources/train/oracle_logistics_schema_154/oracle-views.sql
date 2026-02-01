-- ORACLE Views with CTEs for logistics domain

-- View with CTE
CREATE VIEW logistics.warehouses_summary AS
WITH active_warehouses AS (
    SELECT * FROM logistics.warehouses
    WHERE status = 'active'
),
recent_shipments AS (
    SELECT * FROM logistics.shipments
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.warehouse_id,
    a.name,
    a.status,
    COUNT(r.shipment_id) as recent_count
FROM active_warehouses a
LEFT JOIN recent_shipments r ON a.warehouse_id = r.warehouse_id
GROUP BY a.warehouse_id, a.name, a.status;

-- View with subquery
CREATE VIEW logistics.above_average_routes AS
SELECT * FROM logistics.routes
WHERE amount > (
    SELECT AVG(amount) FROM logistics.routes
);

-- Recursive CTE
CREATE VIEW logistics.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        warehouse_id,
        name,
        warehouse_id as root_id,
        1 as level
    FROM logistics.warehouses
    WHERE warehouse_id IN (SELECT MIN(warehouse_id) FROM logistics.warehouses)
    
    UNION ALL
    
    SELECT 
        t.warehouse_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM logistics.warehouses t
    JOIN hierarchy_tree ht ON t.warehouse_id = ht.warehouse_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

-- Materialized View
CREATE MATERIALIZED VIEW logistics.shipments_stats AS
SELECT 
    warehouse_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM logistics.shipments
GROUP BY warehouse_id;

