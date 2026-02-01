-- MYSQL Triggers for healthcare domain

-- Trigger
CREATE TRIGGER patients_audit_trigger
ON healthcare.patients
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO healthcare.audit_log (table_name, action, timestamp)
    VALUES ('patients', 'CHANGE', GETDATE());
END;

