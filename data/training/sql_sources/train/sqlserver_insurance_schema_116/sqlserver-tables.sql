-- SQLSERVER Tables with Foreign Keys for insurance domain

CREATE TABLE insurance.policies (
    policie_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE insurance.policyholders (
    policyholder_id INT PRIMARY KEY,
    policie_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (policie_id) REFERENCES insurance.policies(policie_id)
);

CREATE TABLE insurance.claims (
    claim_id INT PRIMARY KEY,
    policyholder_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (policyholder_id) REFERENCES insurance.policyholders(policyholder_id)
);

CREATE TABLE insurance.premiums (
    premium_id INT PRIMARY KEY,
    claim_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (claim_id) REFERENCES insurance.claims(claim_id)
);

CREATE TABLE insurance.agents (
    agent_id INT PRIMARY KEY,
    premium_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (premium_id) REFERENCES insurance.premiums(premium_id)
);

CREATE TABLE insurance.beneficiaries (
    beneficiarie_id INT PRIMARY KEY,
    agent_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (agent_id) REFERENCES insurance.agents(agent_id)
);

CREATE TABLE insurance.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

