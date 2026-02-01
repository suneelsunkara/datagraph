-- MYSQL Views with CTEs for healthcare domain

-- View with subquery (MySQL fallback)
CREATE VIEW healthcare.patients_summary AS
SELECT 
    a.patient_id,
    a.name,
    a.status,
    (SELECT COUNT(*) FROM healthcare.doctors r 
     WHERE r.patient_id = a.patient_id) as recent_count
FROM healthcare.patients a
WHERE a.status = 'active';

-- View with subquery
CREATE VIEW healthcare.above_average_appointments AS
SELECT * FROM healthcare.appointments
WHERE amount > (
    SELECT AVG(amount) FROM healthcare.appointments
);

