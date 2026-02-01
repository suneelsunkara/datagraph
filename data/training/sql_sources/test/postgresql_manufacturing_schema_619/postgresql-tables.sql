-- POSTGRESQL Tables with Foreign Keys for manufacturing domain

CREATE TABLE manufacturing.plants (
    plant_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE manufacturing.machines (
    machine_id INT PRIMARY KEY,
    plant_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (plant_id) REFERENCES manufacturing.plants(plant_id)
);

CREATE TABLE manufacturing.production_runs (
    production_run_id INT PRIMARY KEY,
    machine_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (machine_id) REFERENCES manufacturing.machines(machine_id)
);

CREATE TABLE manufacturing.materials (
    material_id INT PRIMARY KEY,
    production_run_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (production_run_id) REFERENCES manufacturing.production_runs(production_run_id)
);

CREATE TABLE manufacturing.quality_checks (
    quality_check_id INT PRIMARY KEY,
    material_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (material_id) REFERENCES manufacturing.materials(material_id)
);

CREATE TABLE manufacturing.inventory (
    inventor_id INT PRIMARY KEY,
    quality_check_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (quality_check_id) REFERENCES manufacturing.quality_checks(quality_check_id)
);

CREATE TABLE manufacturing.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

