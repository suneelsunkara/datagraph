-- ORACLE Functions with subqueries for logistics domain

-- Oracle function with subquery
CREATE OR REPLACE FUNCTION logistics.get_above_average_count RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM logistics.routes
    WHERE amount > (SELECT AVG(amount) FROM logistics.routes);
    RETURN v_count;
END;
/

-- Oracle function calling another function
CREATE OR REPLACE FUNCTION logistics.get_total_active RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    v_count := logistics.get_above_average_count();
    RETURN v_count * 2;
END;
/

