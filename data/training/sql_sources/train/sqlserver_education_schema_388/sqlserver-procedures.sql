-- SQLSERVER Procedures for education domain

-- Procedure
CREATE PROCEDURE education.update_students_stats AS
BEGIN
    UPDATE education.students SET updated_at = GETDATE();
    
    INSERT INTO education.audit_log (table_name, action, timestamp)
    VALUES ('students', 'UPDATE', GETDATE());
END;

