-- SQLSERVER Functions with subqueries for finance domain

-- Function with subquery
CREATE FUNCTION finance.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM finance.transactions
    WHERE amount > (SELECT AVG(amount) FROM finance.transactions);
    RETURN @count;
END;

