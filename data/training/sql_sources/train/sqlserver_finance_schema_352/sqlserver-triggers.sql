-- SQLSERVER Triggers for finance domain

-- Trigger
CREATE TRIGGER accounts_audit_trigger
ON finance.accounts
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO finance.audit_log (table_name, action, timestamp)
    VALUES ('accounts', 'CHANGE', GETDATE());
END;

