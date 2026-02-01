-- MYSQL Procedures for healthcare domain

-- Procedure
CREATE PROCEDURE healthcare.update_patients_stats AS
BEGIN
    UPDATE healthcare.patients SET updated_at = GETDATE();
    
    INSERT INTO healthcare.audit_log (table_name, action, timestamp)
    VALUES ('patients', 'UPDATE', GETDATE());
END;

