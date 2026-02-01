-- ORACLE Procedures for realestate domain

-- Oracle procedure
CREATE OR REPLACE PROCEDURE realestate.update_properties_stats IS
    v_count NUMBER;
BEGIN
    -- Use function
    v_count := realestate.get_above_average_count();
    
    UPDATE realestate.properties SET updated_at = SYSDATE;
    
    INSERT INTO realestate.audit_log (table_name, action, row_id, timestamp)
    VALUES ('properties', 'UPDATE', v_count, SYSDATE);
    
    COMMIT;
END;
/

