-- ORACLE Procedures for finance domain

-- Oracle procedure
CREATE OR REPLACE PROCEDURE finance.update_accounts_stats IS
    v_count NUMBER;
BEGIN
    -- Use function
    v_count := finance.get_above_average_count();
    
    UPDATE finance.accounts SET updated_at = SYSDATE;
    
    INSERT INTO finance.audit_log (table_name, action, row_id, timestamp)
    VALUES ('accounts', 'UPDATE', v_count, SYSDATE);
    
    COMMIT;
END;
/

