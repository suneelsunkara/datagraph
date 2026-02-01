-- ORACLE Views with CTEs for realestate domain

-- View with CTE
CREATE VIEW realestate.properties_summary AS
WITH active_properties AS (
    SELECT * FROM realestate.properties
    WHERE status = 'active'
),
recent_agents AS (
    SELECT * FROM realestate.agents
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.propertie_id,
    a.name,
    a.status,
    COUNT(r.agent_id) as recent_count
FROM active_properties a
LEFT JOIN recent_agents r ON a.propertie_id = r.propertie_id
GROUP BY a.propertie_id, a.name, a.status;

-- View with subquery
CREATE VIEW realestate.above_average_listings AS
SELECT * FROM realestate.listings
WHERE amount > (
    SELECT AVG(amount) FROM realestate.listings
);

-- Recursive CTE
CREATE VIEW realestate.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        propertie_id,
        name,
        propertie_id as root_id,
        1 as level
    FROM realestate.properties
    WHERE propertie_id IN (SELECT MIN(propertie_id) FROM realestate.properties)
    
    UNION ALL
    
    SELECT 
        t.propertie_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM realestate.properties t
    JOIN hierarchy_tree ht ON t.propertie_id = ht.propertie_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

-- Materialized View
CREATE MATERIALIZED VIEW realestate.agents_stats AS
SELECT 
    propertie_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM realestate.agents
GROUP BY propertie_id;

