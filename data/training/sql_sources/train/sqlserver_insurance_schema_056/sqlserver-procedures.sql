-- SQLSERVER Procedures for insurance domain

-- Procedure
CREATE PROCEDURE insurance.update_policies_stats AS
BEGIN
    UPDATE insurance.policies SET updated_at = GETDATE();
    
    INSERT INTO insurance.audit_log (table_name, action, timestamp)
    VALUES ('policies', 'UPDATE', GETDATE());
END;

