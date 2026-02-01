-- MYSQL Procedures for manufacturing domain

-- Procedure
CREATE PROCEDURE manufacturing.update_plants_stats AS
BEGIN
    UPDATE manufacturing.plants SET updated_at = GETDATE();
    
    INSERT INTO manufacturing.audit_log (table_name, action, timestamp)
    VALUES ('plants', 'UPDATE', GETDATE());
END;

