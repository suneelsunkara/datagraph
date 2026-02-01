-- POSTGRESQL Functions with subqueries for telecom domain

-- Function with subquery
CREATE FUNCTION telecom.get_above_average_count() RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) 
        FROM telecom.call_records 
        WHERE amount > (
            SELECT AVG(amount) FROM telecom.call_records
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with correlated subquery
CREATE FUNCTION telecom.get_rank(target_id INT) RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) + 1
        FROM telecom.call_records t1
        WHERE t1.amount > (
            SELECT t2.amount 
            FROM telecom.call_records t2 
            WHERE t2.call_record_id = target_id
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with CTE
CREATE FUNCTION telecom.get_active_total() RETURNS DECIMAL AS $$
BEGIN
    RETURN (
        WITH active_records AS (
            SELECT * FROM telecom.customers
            WHERE status = 'active'
        )
        SELECT COALESCE(SUM((SELECT COUNT(*) FROM telecom.subscriptions t WHERE t.customer_id = ar.customer_id)), 0)
        FROM active_records ar
    );
END;
$$ LANGUAGE plpgsql;

