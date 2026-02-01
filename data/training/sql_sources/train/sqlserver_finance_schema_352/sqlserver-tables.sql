-- SQLSERVER Tables with Foreign Keys for finance domain

CREATE TABLE finance.accounts (
    account_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE finance.customers (
    customer_id INT PRIMARY KEY,
    account_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (account_id) REFERENCES finance.accounts(account_id)
);

CREATE TABLE finance.transactions (
    transaction_id INT PRIMARY KEY,
    customer_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES finance.customers(customer_id)
);

CREATE TABLE finance.portfolios (
    portfolio_id INT PRIMARY KEY,
    transaction_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (transaction_id) REFERENCES finance.transactions(transaction_id)
);

CREATE TABLE finance.securities (
    securitie_id INT PRIMARY KEY,
    portfolio_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (portfolio_id) REFERENCES finance.portfolios(portfolio_id)
);

CREATE TABLE finance.loans (
    loan_id INT PRIMARY KEY,
    securitie_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (securitie_id) REFERENCES finance.securities(securitie_id)
);

CREATE TABLE finance.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

