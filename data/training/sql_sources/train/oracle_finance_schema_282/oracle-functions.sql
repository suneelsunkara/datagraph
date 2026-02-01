-- ORACLE Functions with subqueries for finance domain

-- Oracle function with subquery
CREATE OR REPLACE FUNCTION finance.get_above_average_count RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM finance.transactions
    WHERE amount > (SELECT AVG(amount) FROM finance.transactions);
    RETURN v_count;
END;
/

-- Oracle function calling another function
CREATE OR REPLACE FUNCTION finance.get_total_active RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    v_count := finance.get_above_average_count();
    RETURN v_count * 2;
END;
/

