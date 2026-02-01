-- MYSQL Triggers for telecom domain

-- Trigger
CREATE TRIGGER customers_audit_trigger
ON telecom.customers
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO telecom.audit_log (table_name, action, timestamp)
    VALUES ('customers', 'CHANGE', GETDATE());
END;

