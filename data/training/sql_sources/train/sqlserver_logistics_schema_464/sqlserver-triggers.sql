-- SQLSERVER Triggers for logistics domain

-- Trigger
CREATE TRIGGER warehouses_audit_trigger
ON logistics.warehouses
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO logistics.audit_log (table_name, action, timestamp)
    VALUES ('warehouses', 'CHANGE', GETDATE());
END;

