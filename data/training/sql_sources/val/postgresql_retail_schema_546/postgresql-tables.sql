-- POSTGRESQL Tables with Foreign Keys for retail domain

CREATE TABLE retail.stores (
    store_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE retail.employees (
    employee_id INT PRIMARY KEY,
    store_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (store_id) REFERENCES retail.stores(store_id)
);

CREATE TABLE retail.inventory (
    inventor_id INT PRIMARY KEY,
    employee_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id) REFERENCES retail.employees(employee_id)
);

CREATE TABLE retail.sales (
    sale_id INT PRIMARY KEY,
    inventor_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (inventor_id) REFERENCES retail.inventory(inventor_id)
);

CREATE TABLE retail.suppliers (
    supplier_id INT PRIMARY KEY,
    sale_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sale_id) REFERENCES retail.sales(sale_id)
);

CREATE TABLE retail.products (
    product_id INT PRIMARY KEY,
    supplier_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (supplier_id) REFERENCES retail.suppliers(supplier_id)
);

CREATE TABLE retail.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

