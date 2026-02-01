-- ORACLE Procedures for logistics domain

-- Oracle procedure
CREATE OR REPLACE PROCEDURE logistics.update_warehouses_stats IS
    v_count NUMBER;
BEGIN
    -- Use function
    v_count := logistics.get_above_average_count();
    
    UPDATE logistics.warehouses SET updated_at = SYSDATE;
    
    INSERT INTO logistics.audit_log (table_name, action, row_id, timestamp)
    VALUES ('warehouses', 'UPDATE', v_count, SYSDATE);
    
    COMMIT;
END;
/

