-- SQLSERVER Functions with subqueries for realestate domain

-- Function with subquery
CREATE FUNCTION realestate.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM realestate.listings
    WHERE amount > (SELECT AVG(amount) FROM realestate.listings);
    RETURN @count;
END;

