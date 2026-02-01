-- MYSQL Functions with subqueries for telecom domain

-- Function with subquery
CREATE FUNCTION telecom.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM telecom.call_records
    WHERE amount > (SELECT AVG(amount) FROM telecom.call_records);
    RETURN @count;
END;

