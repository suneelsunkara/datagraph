-- POSTGRESQL Triggers for retail domain

-- Trigger function for audit
CREATE FUNCTION retail.audit_stores_changes()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO retail.audit_log (table_name, action, row_id, timestamp)
    VALUES ('stores', TG_OP, NEW.store_id, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger
CREATE TRIGGER stores_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON retail.stores
FOR EACH ROW
EXECUTE FUNCTION retail.audit_stores_changes();

-- Trigger that modifies another table
CREATE FUNCTION retail.update_employees_on_stores_change()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE retail.employees
    SET updated_at = NOW()
    WHERE store_id = NEW.store_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER stores_cascade_update
AFTER UPDATE ON retail.stores
FOR EACH ROW
EXECUTE FUNCTION retail.update_employees_on_stores_change();

