-- MYSQL Views with CTEs for manufacturing domain

-- View with subquery (MySQL fallback)
CREATE VIEW manufacturing.plants_summary AS
SELECT 
    a.plant_id,
    a.name,
    a.status,
    (SELECT COUNT(*) FROM manufacturing.machines r 
     WHERE r.plant_id = a.plant_id) as recent_count
FROM manufacturing.plants a
WHERE a.status = 'active';

-- View with subquery
CREATE VIEW manufacturing.above_average_production_runs AS
SELECT * FROM manufacturing.production_runs
WHERE amount > (
    SELECT AVG(amount) FROM manufacturing.production_runs
);

