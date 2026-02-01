-- MYSQL Views with CTEs for ecommerce domain

-- View with subquery (MySQL fallback)
CREATE VIEW ecommerce.customers_summary AS
SELECT 
    a.customer_id,
    a.name,
    a.status,
    (SELECT COUNT(*) FROM ecommerce.products r 
     WHERE r.customer_id = a.customer_id) as recent_count
FROM ecommerce.customers a
WHERE a.status = 'active';

-- View with subquery
CREATE VIEW ecommerce.above_average_orders AS
SELECT * FROM ecommerce.orders
WHERE amount > (
    SELECT AVG(amount) FROM ecommerce.orders
);

