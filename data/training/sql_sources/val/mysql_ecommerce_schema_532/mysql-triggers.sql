-- MYSQL Triggers for ecommerce domain

-- Trigger
CREATE TRIGGER customers_audit_trigger
ON ecommerce.customers
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO ecommerce.audit_log (table_name, action, timestamp)
    VALUES ('customers', 'CHANGE', GETDATE());
END;

