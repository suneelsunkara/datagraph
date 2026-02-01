-- POSTGRESQL Procedures for healthcare domain

-- Procedure with temp table
CREATE PROCEDURE healthcare.update_patients_batch() AS $$
BEGIN
    -- Create temp table
    CREATE TEMP TABLE IF NOT EXISTS temp_patients_updates (
        patient_id INT,
        new_status VARCHAR(20)
    );
    
    -- Populate temp table
    INSERT INTO temp_patients_updates
    SELECT patient_id, 'processed'
    FROM healthcare.patients
    WHERE status = 'pending';
    
    -- Update from temp table
    UPDATE healthcare.patients t
    SET status = tu.new_status, updated_at = NOW()
    FROM temp_patients_updates tu
    WHERE t.patient_id = tu.patient_id;
    
    -- Clean up
    DROP TABLE temp_patients_updates;
END;
$$ LANGUAGE plpgsql;

-- Procedure calling function
CREATE PROCEDURE healthcare.process_and_log() AS $$
DECLARE
    v_count INT;
BEGIN
    v_count := healthcare.get_above_average_count();
    
    INSERT INTO healthcare.audit_log (table_name, action, row_id, timestamp)
    VALUES ('patients', 'PROCESSED', v_count, NOW());
END;
$$ LANGUAGE plpgsql;

