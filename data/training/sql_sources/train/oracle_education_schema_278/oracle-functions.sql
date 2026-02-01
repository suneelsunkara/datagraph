-- ORACLE Functions with subqueries for education domain

-- Oracle function with subquery
CREATE OR REPLACE FUNCTION education.get_above_average_count RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM education.courses
    WHERE amount > (SELECT AVG(amount) FROM education.courses);
    RETURN v_count;
END;
/

-- Oracle function calling another function
CREATE OR REPLACE FUNCTION education.get_total_active RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    v_count := education.get_above_average_count();
    RETURN v_count * 2;
END;
/

