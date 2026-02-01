-- POSTGRESQL Procedures for retail domain

-- Procedure with temp table
CREATE PROCEDURE retail.update_stores_batch() AS $$
BEGIN
    -- Create temp table
    CREATE TEMP TABLE IF NOT EXISTS temp_stores_updates (
        store_id INT,
        new_status VARCHAR(20)
    );
    
    -- Populate temp table
    INSERT INTO temp_stores_updates
    SELECT store_id, 'processed'
    FROM retail.stores
    WHERE status = 'pending';
    
    -- Update from temp table
    UPDATE retail.stores t
    SET status = tu.new_status, updated_at = NOW()
    FROM temp_stores_updates tu
    WHERE t.store_id = tu.store_id;
    
    -- Clean up
    DROP TABLE temp_stores_updates;
END;
$$ LANGUAGE plpgsql;

-- Procedure calling function
CREATE PROCEDURE retail.process_and_log() AS $$
DECLARE
    v_count INT;
BEGIN
    v_count := retail.get_above_average_count();
    
    INSERT INTO retail.audit_log (table_name, action, row_id, timestamp)
    VALUES ('stores', 'PROCESSED', v_count, NOW());
END;
$$ LANGUAGE plpgsql;

