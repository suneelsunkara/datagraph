-- POSTGRESQL Views with CTEs for manufacturing domain

-- View with CTE
CREATE VIEW manufacturing.plants_summary AS
WITH active_plants AS (
    SELECT * FROM manufacturing.plants
    WHERE status = 'active'
),
recent_machines AS (
    SELECT * FROM manufacturing.machines
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.plant_id,
    a.name,
    a.status,
    COUNT(r.machine_id) as recent_count
FROM active_plants a
LEFT JOIN recent_machines r ON a.plant_id = r.plant_id
GROUP BY a.plant_id, a.name, a.status;

-- View with subquery
CREATE VIEW manufacturing.above_average_production_runs AS
SELECT * FROM manufacturing.production_runs
WHERE amount > (
    SELECT AVG(amount) FROM manufacturing.production_runs
);

-- Recursive CTE
CREATE VIEW manufacturing.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        plant_id,
        name,
        plant_id as root_id,
        1 as level
    FROM manufacturing.plants
    WHERE plant_id IN (SELECT MIN(plant_id) FROM manufacturing.plants)
    
    UNION ALL
    
    SELECT 
        t.plant_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM manufacturing.plants t
    JOIN hierarchy_tree ht ON t.plant_id = ht.plant_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

-- Materialized View
CREATE MATERIALIZED VIEW manufacturing.machines_stats AS
SELECT 
    plant_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM manufacturing.machines
GROUP BY plant_id;

