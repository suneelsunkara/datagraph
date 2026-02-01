-- POSTGRESQL Functions with subqueries for manufacturing domain

-- Function with subquery
CREATE FUNCTION manufacturing.get_above_average_count() RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) 
        FROM manufacturing.production_runs 
        WHERE amount > (
            SELECT AVG(amount) FROM manufacturing.production_runs
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with correlated subquery
CREATE FUNCTION manufacturing.get_rank(target_id INT) RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) + 1
        FROM manufacturing.production_runs t1
        WHERE t1.amount > (
            SELECT t2.amount 
            FROM manufacturing.production_runs t2 
            WHERE t2.production_run_id = target_id
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with CTE
CREATE FUNCTION manufacturing.get_active_total() RETURNS DECIMAL AS $$
BEGIN
    RETURN (
        WITH active_records AS (
            SELECT * FROM manufacturing.plants
            WHERE status = 'active'
        )
        SELECT COALESCE(SUM((SELECT COUNT(*) FROM manufacturing.machines t WHERE t.plant_id = ar.plant_id)), 0)
        FROM active_records ar
    );
END;
$$ LANGUAGE plpgsql;

