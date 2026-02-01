-- SQLSERVER Functions with subqueries for logistics domain

-- Function with subquery
CREATE FUNCTION logistics.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM logistics.routes
    WHERE amount > (SELECT AVG(amount) FROM logistics.routes);
    RETURN @count;
END;

