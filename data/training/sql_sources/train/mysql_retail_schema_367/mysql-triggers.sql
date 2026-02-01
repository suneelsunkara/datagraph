-- MYSQL Triggers for retail domain

-- Trigger
CREATE TRIGGER stores_audit_trigger
ON retail.stores
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO retail.audit_log (table_name, action, timestamp)
    VALUES ('stores', 'CHANGE', GETDATE());
END;

