-- MYSQL Procedures for ecommerce domain

-- Procedure
CREATE PROCEDURE ecommerce.update_customers_stats AS
BEGIN
    UPDATE ecommerce.customers SET updated_at = GETDATE();
    
    INSERT INTO ecommerce.audit_log (table_name, action, timestamp)
    VALUES ('customers', 'UPDATE', GETDATE());
END;

