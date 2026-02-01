-- SQLSERVER Triggers for insurance domain

-- Trigger
CREATE TRIGGER policies_audit_trigger
ON insurance.policies
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO insurance.audit_log (table_name, action, timestamp)
    VALUES ('policies', 'CHANGE', GETDATE());
END;

