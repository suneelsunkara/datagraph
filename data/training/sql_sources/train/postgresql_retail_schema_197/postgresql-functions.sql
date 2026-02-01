-- POSTGRESQL Functions with subqueries for retail domain

-- Function with subquery
CREATE FUNCTION retail.get_above_average_count() RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) 
        FROM retail.inventory 
        WHERE amount > (
            SELECT AVG(amount) FROM retail.inventory
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with correlated subquery
CREATE FUNCTION retail.get_rank(target_id INT) RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) + 1
        FROM retail.inventory t1
        WHERE t1.amount > (
            SELECT t2.amount 
            FROM retail.inventory t2 
            WHERE t2.inventor_id = target_id
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with CTE
CREATE FUNCTION retail.get_active_total() RETURNS DECIMAL AS $$
BEGIN
    RETURN (
        WITH active_records AS (
            SELECT * FROM retail.stores
            WHERE status = 'active'
        )
        SELECT COALESCE(SUM((SELECT COUNT(*) FROM retail.employees t WHERE t.store_id = ar.store_id)), 0)
        FROM active_records ar
    );
END;
$$ LANGUAGE plpgsql;

