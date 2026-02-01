-- ORACLE Triggers for education domain

-- Oracle trigger
CREATE OR REPLACE TRIGGER education.students_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON education.students
FOR EACH ROW
BEGIN
    INSERT INTO education.audit_log (table_name, action, row_id, timestamp)
    VALUES ('students', CASE 
        WHEN INSERTING THEN 'INSERT'
        WHEN UPDATING THEN 'UPDATE'
        WHEN DELETING THEN 'DELETE'
    END, :NEW.student_id, SYSDATE);
END;
/

