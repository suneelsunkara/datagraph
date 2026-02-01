-- MYSQL Triggers for manufacturing domain

-- Trigger
CREATE TRIGGER plants_audit_trigger
ON manufacturing.plants
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO manufacturing.audit_log (table_name, action, timestamp)
    VALUES ('plants', 'CHANGE', GETDATE());
END;

