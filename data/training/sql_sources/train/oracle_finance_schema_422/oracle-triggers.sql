-- ORACLE Triggers for finance domain

-- Oracle trigger
CREATE OR REPLACE TRIGGER finance.accounts_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON finance.accounts
FOR EACH ROW
BEGIN
    INSERT INTO finance.audit_log (table_name, action, row_id, timestamp)
    VALUES ('accounts', CASE 
        WHEN INSERTING THEN 'INSERT'
        WHEN UPDATING THEN 'UPDATE'
        WHEN DELETING THEN 'DELETE'
    END, :NEW.account_id, SYSDATE);
END;
/

