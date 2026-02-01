-- SQLSERVER Tables with Foreign Keys for education domain

CREATE TABLE education.students (
    student_id INT PRIMARY KEY,
    name VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE education.teachers (
    teacher_id INT PRIMARY KEY,
    student_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES education.students(student_id)
);

CREATE TABLE education.courses (
    course_id INT PRIMARY KEY,
    teacher_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (teacher_id) REFERENCES education.teachers(teacher_id)
);

CREATE TABLE education.enrollments (
    enrollment_id INT PRIMARY KEY,
    course_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (course_id) REFERENCES education.courses(course_id)
);

CREATE TABLE education.grades (
    grade_id INT PRIMARY KEY,
    enrollment_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (enrollment_id) REFERENCES education.enrollments(enrollment_id)
);

CREATE TABLE education.departments (
    department_id INT PRIMARY KEY,
    grade_id INT,
    name VARCHAR(100),
    amount DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (grade_id) REFERENCES education.grades(grade_id)
);

CREATE TABLE education.audit_log (
    audit_id INT PRIMARY KEY,
    table_name VARCHAR(100),
    action VARCHAR(20),
    row_id INT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

