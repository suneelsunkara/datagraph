-- SQLSERVER Procedures for logistics domain

-- Procedure
CREATE PROCEDURE logistics.update_warehouses_stats AS
BEGIN
    UPDATE logistics.warehouses SET updated_at = GETDATE();
    
    INSERT INTO logistics.audit_log (table_name, action, timestamp)
    VALUES ('warehouses', 'UPDATE', GETDATE());
END;

