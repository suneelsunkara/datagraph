-- SQLSERVER Triggers for education domain

-- Trigger
CREATE TRIGGER students_audit_trigger
ON education.students
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO education.audit_log (table_name, action, timestamp)
    VALUES ('students', 'CHANGE', GETDATE());
END;

