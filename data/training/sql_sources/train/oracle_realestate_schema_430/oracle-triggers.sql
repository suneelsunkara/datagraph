-- ORACLE Triggers for realestate domain

-- Oracle trigger
CREATE OR REPLACE TRIGGER realestate.properties_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON realestate.properties
FOR EACH ROW
BEGIN
    INSERT INTO realestate.audit_log (table_name, action, row_id, timestamp)
    VALUES ('properties', CASE 
        WHEN INSERTING THEN 'INSERT'
        WHEN UPDATING THEN 'UPDATE'
        WHEN DELETING THEN 'DELETE'
    END, :NEW.propertie_id, SYSDATE);
END;
/

