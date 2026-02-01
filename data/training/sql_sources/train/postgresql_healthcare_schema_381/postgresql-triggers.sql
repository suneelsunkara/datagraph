-- POSTGRESQL Triggers for healthcare domain

-- Trigger function for audit
CREATE FUNCTION healthcare.audit_patients_changes()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO healthcare.audit_log (table_name, action, row_id, timestamp)
    VALUES ('patients', TG_OP, NEW.patient_id, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger
CREATE TRIGGER patients_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON healthcare.patients
FOR EACH ROW
EXECUTE FUNCTION healthcare.audit_patients_changes();

-- Trigger that modifies another table
CREATE FUNCTION healthcare.update_doctors_on_patients_change()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE healthcare.doctors
    SET updated_at = NOW()
    WHERE patient_id = NEW.patient_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER patients_cascade_update
AFTER UPDATE ON healthcare.patients
FOR EACH ROW
EXECUTE FUNCTION healthcare.update_doctors_on_patients_change();

