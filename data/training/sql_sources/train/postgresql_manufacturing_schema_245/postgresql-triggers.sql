-- POSTGRESQL Triggers for manufacturing domain

-- Trigger function for audit
CREATE FUNCTION manufacturing.audit_plants_changes()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO manufacturing.audit_log (table_name, action, row_id, timestamp)
    VALUES ('plants', TG_OP, NEW.plant_id, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger
CREATE TRIGGER plants_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON manufacturing.plants
FOR EACH ROW
EXECUTE FUNCTION manufacturing.audit_plants_changes();

-- Trigger that modifies another table
CREATE FUNCTION manufacturing.update_machines_on_plants_change()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE manufacturing.machines
    SET updated_at = NOW()
    WHERE plant_id = NEW.plant_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER plants_cascade_update
AFTER UPDATE ON manufacturing.plants
FOR EACH ROW
EXECUTE FUNCTION manufacturing.update_machines_on_plants_change();

