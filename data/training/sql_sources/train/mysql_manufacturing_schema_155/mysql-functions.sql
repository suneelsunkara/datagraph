-- MYSQL Functions with subqueries for manufacturing domain

-- Function with subquery
CREATE FUNCTION manufacturing.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM manufacturing.production_runs
    WHERE amount > (SELECT AVG(amount) FROM manufacturing.production_runs);
    RETURN @count;
END;

