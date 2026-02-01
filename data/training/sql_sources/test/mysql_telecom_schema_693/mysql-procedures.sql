-- MYSQL Procedures for telecom domain

-- Procedure
CREATE PROCEDURE telecom.update_customers_stats AS
BEGIN
    UPDATE telecom.customers SET updated_at = GETDATE();
    
    INSERT INTO telecom.audit_log (table_name, action, timestamp)
    VALUES ('customers', 'UPDATE', GETDATE());
END;

