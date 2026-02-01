-- ORACLE Procedures for insurance domain

-- Oracle procedure
CREATE OR REPLACE PROCEDURE insurance.update_policies_stats IS
    v_count NUMBER;
BEGIN
    -- Use function
    v_count := insurance.get_above_average_count();
    
    UPDATE insurance.policies SET updated_at = SYSDATE;
    
    INSERT INTO insurance.audit_log (table_name, action, row_id, timestamp)
    VALUES ('policies', 'UPDATE', v_count, SYSDATE);
    
    COMMIT;
END;
/

