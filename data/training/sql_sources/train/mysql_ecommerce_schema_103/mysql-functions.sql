-- MYSQL Functions with subqueries for ecommerce domain

-- Function with subquery
CREATE FUNCTION ecommerce.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM ecommerce.orders
    WHERE amount > (SELECT AVG(amount) FROM ecommerce.orders);
    RETURN @count;
END;

