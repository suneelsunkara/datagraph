-- ORACLE Functions with subqueries for insurance domain

-- Oracle function with subquery
CREATE OR REPLACE FUNCTION insurance.get_above_average_count RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM insurance.claims
    WHERE amount > (SELECT AVG(amount) FROM insurance.claims);
    RETURN v_count;
END;
/

-- Oracle function calling another function
CREATE OR REPLACE FUNCTION insurance.get_total_active RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    v_count := insurance.get_above_average_count();
    RETURN v_count * 2;
END;
/

