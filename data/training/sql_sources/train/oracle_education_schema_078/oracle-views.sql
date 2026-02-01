-- ORACLE Views with CTEs for education domain

-- View with CTE
CREATE VIEW education.students_summary AS
WITH active_students AS (
    SELECT * FROM education.students
    WHERE status = 'active'
),
recent_teachers AS (
    SELECT * FROM education.teachers
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.student_id,
    a.name,
    a.status,
    COUNT(r.teacher_id) as recent_count
FROM active_students a
LEFT JOIN recent_teachers r ON a.student_id = r.student_id
GROUP BY a.student_id, a.name, a.status;

-- View with subquery
CREATE VIEW education.above_average_courses AS
SELECT * FROM education.courses
WHERE amount > (
    SELECT AVG(amount) FROM education.courses
);

-- Recursive CTE
CREATE VIEW education.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        student_id,
        name,
        student_id as root_id,
        1 as level
    FROM education.students
    WHERE student_id IN (SELECT MIN(student_id) FROM education.students)
    
    UNION ALL
    
    SELECT 
        t.student_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM education.students t
    JOIN hierarchy_tree ht ON t.student_id = ht.student_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

-- Materialized View
CREATE MATERIALIZED VIEW education.teachers_stats AS
SELECT 
    student_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM education.teachers
GROUP BY student_id;

