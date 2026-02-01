-- POSTGRESQL Functions with subqueries for healthcare domain

-- Function with subquery
CREATE FUNCTION healthcare.get_above_average_count() RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) 
        FROM healthcare.appointments 
        WHERE amount > (
            SELECT AVG(amount) FROM healthcare.appointments
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with correlated subquery
CREATE FUNCTION healthcare.get_rank(target_id INT) RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) + 1
        FROM healthcare.appointments t1
        WHERE t1.amount > (
            SELECT t2.amount 
            FROM healthcare.appointments t2 
            WHERE t2.appointment_id = target_id
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with CTE
CREATE FUNCTION healthcare.get_active_total() RETURNS DECIMAL AS $$
BEGIN
    RETURN (
        WITH active_records AS (
            SELECT * FROM healthcare.patients
            WHERE status = 'active'
        )
        SELECT COALESCE(SUM((SELECT COUNT(*) FROM healthcare.doctors t WHERE t.patient_id = ar.patient_id)), 0)
        FROM active_records ar
    );
END;
$$ LANGUAGE plpgsql;

