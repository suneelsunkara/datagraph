-- ORACLE Procedures for education domain

-- Oracle procedure
CREATE OR REPLACE PROCEDURE education.update_students_stats IS
    v_count NUMBER;
BEGIN
    -- Use function
    v_count := education.get_above_average_count();
    
    UPDATE education.students SET updated_at = SYSDATE;
    
    INSERT INTO education.audit_log (table_name, action, row_id, timestamp)
    VALUES ('students', 'UPDATE', v_count, SYSDATE);
    
    COMMIT;
END;
/

