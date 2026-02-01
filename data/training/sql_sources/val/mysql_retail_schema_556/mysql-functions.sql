-- MYSQL Functions with subqueries for retail domain

-- Function with subquery
CREATE FUNCTION retail.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM retail.inventory
    WHERE amount > (SELECT AVG(amount) FROM retail.inventory);
    RETURN @count;
END;

