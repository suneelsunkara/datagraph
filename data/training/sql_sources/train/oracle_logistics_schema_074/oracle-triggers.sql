-- ORACLE Triggers for logistics domain

-- Oracle trigger
CREATE OR REPLACE TRIGGER logistics.warehouses_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON logistics.warehouses
FOR EACH ROW
BEGIN
    INSERT INTO logistics.audit_log (table_name, action, row_id, timestamp)
    VALUES ('warehouses', CASE 
        WHEN INSERTING THEN 'INSERT'
        WHEN UPDATING THEN 'UPDATE'
        WHEN DELETING THEN 'DELETE'
    END, :NEW.warehouse_id, SYSDATE);
END;
/

