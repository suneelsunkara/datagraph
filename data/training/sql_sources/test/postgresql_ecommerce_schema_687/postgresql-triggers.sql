-- POSTGRESQL Triggers for ecommerce domain

-- Trigger function for audit
CREATE FUNCTION ecommerce.audit_customers_changes()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO ecommerce.audit_log (table_name, action, row_id, timestamp)
    VALUES ('customers', TG_OP, NEW.customer_id, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger
CREATE TRIGGER customers_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON ecommerce.customers
FOR EACH ROW
EXECUTE FUNCTION ecommerce.audit_customers_changes();

-- Trigger that modifies another table
CREATE FUNCTION ecommerce.update_products_on_customers_change()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE ecommerce.products
    SET updated_at = NOW()
    WHERE customer_id = NEW.customer_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER customers_cascade_update
AFTER UPDATE ON ecommerce.customers
FOR EACH ROW
EXECUTE FUNCTION ecommerce.update_products_on_customers_change();

