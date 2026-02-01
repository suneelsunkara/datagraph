-- SQLSERVER Tables with Foreign Keys for logistics domain

CREATE TABLE logistics.warehouses (
    warehouse_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE logistics.shipments (
    shipment_id INT PRIMARY KEY,
    warehouse_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (warehouse_id) REFERENCES logistics.warehouses(warehouse_id)
);

CREATE TABLE logistics.routes (
    route_id INT PRIMARY KEY,
    shipment_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (shipment_id) REFERENCES logistics.shipments(shipment_id)
);

CREATE TABLE logistics.drivers (
    driver_id INT PRIMARY KEY,
    route_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (route_id) REFERENCES logistics.routes(route_id)
);

CREATE TABLE logistics.vehicles (
    vehicle_id INT PRIMARY KEY,
    driver_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (driver_id) REFERENCES logistics.drivers(driver_id)
);

CREATE TABLE logistics.deliveries (
    deliverie_id INT PRIMARY KEY,
    vehicle_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (vehicle_id) REFERENCES logistics.vehicles(vehicle_id)
);

CREATE TABLE logistics.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

