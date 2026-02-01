-- MYSQL Procedures for retail domain

-- Procedure
CREATE PROCEDURE retail.update_stores_stats AS
BEGIN
    UPDATE retail.stores SET updated_at = GETDATE();
    
    INSERT INTO retail.audit_log (table_name, action, timestamp)
    VALUES ('stores', 'UPDATE', GETDATE());
END;

