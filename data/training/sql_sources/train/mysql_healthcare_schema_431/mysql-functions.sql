-- MYSQL Functions with subqueries for healthcare domain

-- Function with subquery
CREATE FUNCTION healthcare.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM healthcare.appointments
    WHERE amount > (SELECT AVG(amount) FROM healthcare.appointments);
    RETURN @count;
END;

