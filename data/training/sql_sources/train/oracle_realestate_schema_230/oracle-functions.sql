-- ORACLE Functions with subqueries for realestate domain

-- Oracle function with subquery
CREATE OR REPLACE FUNCTION realestate.get_above_average_count RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM realestate.listings
    WHERE amount > (SELECT AVG(amount) FROM realestate.listings);
    RETURN v_count;
END;
/

-- Oracle function calling another function
CREATE OR REPLACE FUNCTION realestate.get_total_active RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    v_count := realestate.get_above_average_count();
    RETURN v_count * 2;
END;
/

