-- SQLSERVER Tables with Foreign Keys for realestate domain

CREATE TABLE realestate.properties (
    propertie_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE realestate.agents (
    agent_id INT PRIMARY KEY,
    propertie_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (propertie_id) REFERENCES realestate.properties(propertie_id)
);

CREATE TABLE realestate.listings (
    listing_id INT PRIMARY KEY,
    agent_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (agent_id) REFERENCES realestate.agents(agent_id)
);

CREATE TABLE realestate.offers (
    offer_id INT PRIMARY KEY,
    listing_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (listing_id) REFERENCES realestate.listings(listing_id)
);

CREATE TABLE realestate.buyers (
    buyer_id INT PRIMARY KEY,
    offer_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (offer_id) REFERENCES realestate.offers(offer_id)
);

CREATE TABLE realestate.transactions (
    transaction_id INT PRIMARY KEY,
    buyer_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (buyer_id) REFERENCES realestate.buyers(buyer_id)
);

CREATE TABLE realestate.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

