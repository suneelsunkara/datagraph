-- POSTGRESQL Tables with Foreign Keys for ecommerce domain

CREATE TABLE ecommerce.customers (
    customer_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE ecommerce.products (
    product_id INT PRIMARY KEY,
    customer_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES ecommerce.customers(customer_id)
);

CREATE TABLE ecommerce.orders (
    order_id INT PRIMARY KEY,
    product_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES ecommerce.products(product_id)
);

CREATE TABLE ecommerce.order_items (
    order_item_id INT PRIMARY KEY,
    order_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES ecommerce.orders(order_id)
);

CREATE TABLE ecommerce.payments (
    payment_id INT PRIMARY KEY,
    order_item_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_item_id) REFERENCES ecommerce.order_items(order_item_id)
);

CREATE TABLE ecommerce.shipments (
    shipment_id INT PRIMARY KEY,
    payment_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (payment_id) REFERENCES ecommerce.payments(payment_id)
);

CREATE TABLE ecommerce.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

