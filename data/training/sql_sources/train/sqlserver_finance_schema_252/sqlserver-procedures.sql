-- SQLSERVER Procedures for finance domain

-- Procedure
CREATE PROCEDURE finance.update_accounts_stats AS
BEGIN
    UPDATE finance.accounts SET updated_at = GETDATE();
    
    INSERT INTO finance.audit_log (table_name, action, timestamp)
    VALUES ('accounts', 'UPDATE', GETDATE());
END;

