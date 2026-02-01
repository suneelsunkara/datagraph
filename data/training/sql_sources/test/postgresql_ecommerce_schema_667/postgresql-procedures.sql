-- POSTGRESQL Procedures for ecommerce domain

-- Procedure with temp table
CREATE PROCEDURE ecommerce.update_customers_batch() AS $$
BEGIN
    -- Create temp table
    CREATE TEMP TABLE IF NOT EXISTS temp_customers_updates (
        customer_id INT,
        new_status VARCHAR(20)
    );
    
    -- Populate temp table
    INSERT INTO temp_customers_updates
    SELECT customer_id, 'processed'
    FROM ecommerce.customers
    WHERE status = 'pending';
    
    -- Update from temp table
    UPDATE ecommerce.customers t
    SET status = tu.new_status, updated_at = NOW()
    FROM temp_customers_updates tu
    WHERE t.customer_id = tu.customer_id;
    
    -- Clean up
    DROP TABLE temp_customers_updates;
END;
$$ LANGUAGE plpgsql;

-- Procedure calling function
CREATE PROCEDURE ecommerce.process_and_log() AS $$
DECLARE
    v_count INT;
BEGIN
    v_count := ecommerce.get_above_average_count();
    
    INSERT INTO ecommerce.audit_log (table_name, action, row_id, timestamp)
    VALUES ('customers', 'PROCESSED', v_count, NOW());
END;
$$ LANGUAGE plpgsql;

