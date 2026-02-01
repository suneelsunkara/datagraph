-- POSTGRESQL Views with CTEs for healthcare domain

-- View with CTE
CREATE VIEW healthcare.patients_summary AS
WITH active_patients AS (
    SELECT * FROM healthcare.patients
    WHERE status = 'active'
),
recent_doctors AS (
    SELECT * FROM healthcare.doctors
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.patient_id,
    a.name,
    a.status,
    COUNT(r.doctor_id) as recent_count
FROM active_patients a
LEFT JOIN recent_doctors r ON a.patient_id = r.patient_id
GROUP BY a.patient_id, a.name, a.status;

-- View with subquery
CREATE VIEW healthcare.above_average_appointments AS
SELECT * FROM healthcare.appointments
WHERE amount > (
    SELECT AVG(amount) FROM healthcare.appointments
);

-- Recursive CTE
CREATE VIEW healthcare.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        patient_id,
        name,
        patient_id as root_id,
        1 as level
    FROM healthcare.patients
    WHERE patient_id IN (SELECT MIN(patient_id) FROM healthcare.patients)
    
    UNION ALL
    
    SELECT 
        t.patient_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM healthcare.patients t
    JOIN hierarchy_tree ht ON t.patient_id = ht.patient_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

-- Materialized View
CREATE MATERIALIZED VIEW healthcare.doctors_stats AS
SELECT 
    patient_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM healthcare.doctors
GROUP BY patient_id;

