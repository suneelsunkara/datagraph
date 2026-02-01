-- POSTGRESQL Procedures for manufacturing domain

-- Procedure with temp table
CREATE PROCEDURE manufacturing.update_plants_batch() AS $$
BEGIN
    -- Create temp table
    CREATE TEMP TABLE IF NOT EXISTS temp_plants_updates (
        plant_id INT,
        new_status VARCHAR(20)
    );
    
    -- Populate temp table
    INSERT INTO temp_plants_updates
    SELECT plant_id, 'processed'
    FROM manufacturing.plants
    WHERE status = 'pending';
    
    -- Update from temp table
    UPDATE manufacturing.plants t
    SET status = tu.new_status, updated_at = NOW()
    FROM temp_plants_updates tu
    WHERE t.plant_id = tu.plant_id;
    
    -- Clean up
    DROP TABLE temp_plants_updates;
END;
$$ LANGUAGE plpgsql;

-- Procedure calling function
CREATE PROCEDURE manufacturing.process_and_log() AS $$
DECLARE
    v_count INT;
BEGIN
    v_count := manufacturing.get_above_average_count();
    
    INSERT INTO manufacturing.audit_log (table_name, action, row_id, timestamp)
    VALUES ('plants', 'PROCESSED', v_count, NOW());
END;
$$ LANGUAGE plpgsql;

