-- SQLSERVER Functions with subqueries for education domain

-- Function with subquery
CREATE FUNCTION education.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM education.courses
    WHERE amount > (SELECT AVG(amount) FROM education.courses);
    RETURN @count;
END;

