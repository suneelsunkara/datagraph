-- ORACLE Triggers for insurance domain

-- Oracle trigger
CREATE OR REPLACE TRIGGER insurance.policies_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON insurance.policies
FOR EACH ROW
BEGIN
    INSERT INTO insurance.audit_log (table_name, action, row_id, timestamp)
    VALUES ('policies', CASE 
        WHEN INSERTING THEN 'INSERT'
        WHEN UPDATING THEN 'UPDATE'
        WHEN DELETING THEN 'DELETE'
    END, :NEW.policie_id, SYSDATE);
END;
/

