-- MYSQL Views with CTEs for telecom domain

-- View with subquery (MySQL fallback)
CREATE VIEW telecom.customers_summary AS
SELECT 
    a.customer_id,
    a.name,
    a.status,
    (SELECT COUNT(*) FROM telecom.subscriptions r 
     WHERE r.customer_id = a.customer_id) as recent_count
FROM telecom.customers a
WHERE a.status = 'active';

-- View with subquery
CREATE VIEW telecom.above_average_call_records AS
SELECT * FROM telecom.call_records
WHERE amount > (
    SELECT AVG(amount) FROM telecom.call_records
);

