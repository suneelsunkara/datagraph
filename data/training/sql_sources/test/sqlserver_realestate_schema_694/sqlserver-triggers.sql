-- SQLSERVER Triggers for realestate domain

-- Trigger
CREATE TRIGGER properties_audit_trigger
ON realestate.properties
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO realestate.audit_log (table_name, action, timestamp)
    VALUES ('properties', 'CHANGE', GETDATE());
END;

