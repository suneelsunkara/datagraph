-- MYSQL Views with CTEs for retail domain

-- View with subquery (MySQL fallback)
CREATE VIEW retail.stores_summary AS
SELECT 
    a.store_id,
    a.name,
    a.status,
    (SELECT COUNT(*) FROM retail.employees r 
     WHERE r.store_id = a.store_id) as recent_count
FROM retail.stores a
WHERE a.status = 'active';

-- View with subquery
CREATE VIEW retail.above_average_inventory AS
SELECT * FROM retail.inventory
WHERE amount > (
    SELECT AVG(amount) FROM retail.inventory
);

