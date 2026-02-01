-- SQLSERVER Procedures for realestate domain

-- Procedure
CREATE PROCEDURE realestate.update_properties_stats AS
BEGIN
    UPDATE realestate.properties SET updated_at = GETDATE();
    
    INSERT INTO realestate.audit_log (table_name, action, timestamp)
    VALUES ('properties', 'UPDATE', GETDATE());
END;

