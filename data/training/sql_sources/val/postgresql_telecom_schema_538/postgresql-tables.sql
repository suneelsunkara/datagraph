-- POSTGRESQL Tables with Foreign Keys for telecom domain

CREATE TABLE telecom.customers (
    customer_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE telecom.subscriptions (
    subscription_id INT PRIMARY KEY,
    customer_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES telecom.customers(customer_id)
);

CREATE TABLE telecom.call_records (
    call_record_id INT PRIMARY KEY,
    subscription_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (subscription_id) REFERENCES telecom.subscriptions(subscription_id)
);

CREATE TABLE telecom.towers (
    tower_id INT PRIMARY KEY,
    call_record_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (call_record_id) REFERENCES telecom.call_records(call_record_id)
);

CREATE TABLE telecom.devices (
    device_id INT PRIMARY KEY,
    tower_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tower_id) REFERENCES telecom.towers(tower_id)
);

CREATE TABLE telecom.bills (
    bill_id INT PRIMARY KEY,
    device_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (device_id) REFERENCES telecom.devices(device_id)
);

CREATE TABLE telecom.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

