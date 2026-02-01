-- POSTGRESQL Tables with Foreign Keys for healthcare domain

CREATE TABLE healthcare.patients (
    patient_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE healthcare.doctors (
    doctor_id INT PRIMARY KEY,
    patient_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patient_id) REFERENCES healthcare.patients(patient_id)
);

CREATE TABLE healthcare.appointments (
    appointment_id INT PRIMARY KEY,
    doctor_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (doctor_id) REFERENCES healthcare.doctors(doctor_id)
);

CREATE TABLE healthcare.prescriptions (
    prescription_id INT PRIMARY KEY,
    appointment_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (appointment_id) REFERENCES healthcare.appointments(appointment_id)
);

CREATE TABLE healthcare.medical_records (
    medical_record_id INT PRIMARY KEY,
    prescription_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (prescription_id) REFERENCES healthcare.prescriptions(prescription_id)
);

CREATE TABLE healthcare.insurance_claims (
    insurance_claim_id INT PRIMARY KEY,
    medical_record_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (medical_record_id) REFERENCES healthcare.medical_records(medical_record_id)
);

CREATE TABLE healthcare.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

