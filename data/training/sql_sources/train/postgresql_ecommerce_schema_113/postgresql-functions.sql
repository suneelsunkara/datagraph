-- POSTGRESQL Functions with subqueries for ecommerce domain

-- Function with subquery
CREATE FUNCTION ecommerce.get_above_average_count() RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) 
        FROM ecommerce.orders 
        WHERE amount > (
            SELECT AVG(amount) FROM ecommerce.orders
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with correlated subquery
CREATE FUNCTION ecommerce.get_rank(target_id INT) RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) + 1
        FROM ecommerce.orders t1
        WHERE t1.amount > (
            SELECT t2.amount 
            FROM ecommerce.orders t2 
            WHERE t2.order_id = target_id
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with CTE
CREATE FUNCTION ecommerce.get_active_total() RETURNS DECIMAL AS $$
BEGIN
    RETURN (
        WITH active_records AS (
            SELECT * FROM ecommerce.customers
            WHERE status = 'active'
        )
        SELECT COALESCE(SUM((SELECT COUNT(*) FROM ecommerce.products t WHERE t.customer_id = ar.customer_id)), 0)
        FROM active_records ar
    );
END;
$$ LANGUAGE plpgsql;

