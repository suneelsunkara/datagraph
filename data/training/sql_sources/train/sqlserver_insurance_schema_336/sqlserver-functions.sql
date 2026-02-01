-- SQLSERVER Functions with subqueries for insurance domain

-- Function with subquery
CREATE FUNCTION insurance.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM insurance.claims
    WHERE amount > (SELECT AVG(amount) FROM insurance.claims);
    RETURN @count;
END;

