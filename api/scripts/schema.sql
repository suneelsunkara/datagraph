-- ============================================================================
-- Lakebase Schema for Hierarchical Multi-Tenant Data Model Extraction
-- ============================================================================
-- Lakebase is PostgreSQL-compatible, so we use standard PostgreSQL syntax
-- 
-- This schema implements the Customer → Business Unit → Usecase hierarchy
-- with metadata for extractions stored in Lakebase, while actual files
-- remain in Unity Catalog Volumes.
--
-- See: IMPLEMENTATION_PLAN.md Phase 1.2 for details
-- ============================================================================

-- ============================================================================
-- Customers Table
-- ============================================================================
CREATE TABLE IF NOT EXISTS customers (
    customer_id VARCHAR(255) PRIMARY KEY,
    customer_name VARCHAR(255) NOT NULL UNIQUE,
    industry VARCHAR(100),
    region VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    metadata JSONB,
    CONSTRAINT customers_name_not_empty CHECK (LENGTH(customer_name) > 0)
);

-- Indexes for fast customer queries
CREATE INDEX IF NOT EXISTS idx_customer_name ON customers(customer_name);
CREATE INDEX IF NOT EXISTS idx_customer_active ON customers(active) WHERE active = TRUE;
CREATE INDEX IF NOT EXISTS idx_customer_industry ON customers(industry) WHERE industry IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customer_created_at ON customers(created_at DESC);

-- Comment on table
COMMENT ON TABLE customers IS 'Top-level tenant/organization in the hierarchy. Each customer represents an independent organization.';

-- ============================================================================
-- Business Units Table
-- ============================================================================
CREATE TABLE IF NOT EXISTS business_units (
    bu_id VARCHAR(255) PRIMARY KEY,
    bu_name VARCHAR(255) NOT NULL,
    customer_id VARCHAR(255) NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    metadata JSONB,
    CONSTRAINT bu_name_not_empty CHECK (LENGTH(bu_name) > 0),
    CONSTRAINT bu_unique_per_customer UNIQUE (customer_id, bu_name),
    CONSTRAINT fk_bu_customer FOREIGN KEY (customer_id) 
        REFERENCES customers(customer_id) 
        ON DELETE CASCADE
        ON UPDATE CASCADE
);

-- Indexes for fast BU queries
CREATE INDEX IF NOT EXISTS idx_bu_customer ON business_units(customer_id);
CREATE INDEX IF NOT EXISTS idx_bu_name ON business_units(bu_name);
CREATE INDEX IF NOT EXISTS idx_bu_active ON business_units(active) WHERE active = TRUE;
CREATE INDEX IF NOT EXISTS idx_bu_created_at ON business_units(created_at DESC);

-- Comment on table
COMMENT ON TABLE business_units IS 'Business units/departments within a customer organization. Enables departmental isolation.';

-- ============================================================================
-- Usecases Table
-- ============================================================================
CREATE TABLE IF NOT EXISTS usecases (
    usecase_id VARCHAR(255) PRIMARY KEY,
    usecase_name VARCHAR(255) NOT NULL,
    usecase_description TEXT,
    bu_id VARCHAR(255) NOT NULL,
    customer_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    tags TEXT[],
    expected_sources TEXT[],  -- ['sql_sources', 'non_sql_sources', 'image_sources']
    metadata JSONB,
    CONSTRAINT usecase_name_not_empty CHECK (LENGTH(usecase_name) > 0),
    CONSTRAINT usecase_unique_per_bu UNIQUE (bu_id, usecase_name),
    CONSTRAINT fk_usecase_bu FOREIGN KEY (bu_id) 
        REFERENCES business_units(bu_id) 
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_usecase_customer FOREIGN KEY (customer_id) 
        REFERENCES customers(customer_id) 
        ON DELETE CASCADE
        ON UPDATE CASCADE
);

-- Indexes for fast usecase queries
CREATE INDEX IF NOT EXISTS idx_usecase_bu ON usecases(bu_id);
CREATE INDEX IF NOT EXISTS idx_usecase_customer ON usecases(customer_id);
CREATE INDEX IF NOT EXISTS idx_usecase_name ON usecases(usecase_name);
CREATE INDEX IF NOT EXISTS idx_usecase_active ON usecases(active) WHERE active = TRUE;
CREATE INDEX IF NOT EXISTS idx_usecase_tags ON usecases USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_usecase_created_at ON usecases(created_at DESC);

-- Comment on table
COMMENT ON TABLE usecases IS 'Specific use cases/projects within a business unit. Extractions are tagged to usecases.';

-- ============================================================================
-- Extractions Metadata Table
-- ============================================================================
-- This table stores METADATA about extractions, NOT the actual data
-- Actual files are stored in Unity Catalog Volumes
-- This enables fast queries across all extractions without scanning files
CREATE TABLE IF NOT EXISTS extractions (
    session_id VARCHAR(255) PRIMARY KEY,
    usecase_id VARCHAR(255) NOT NULL,
    bu_id VARCHAR(255) NOT NULL,
    customer_id VARCHAR(255) NOT NULL,
    
    -- Source type
    source_type VARCHAR(50) NOT NULL,  -- 'sql_sources', 'non_sql_sources', 'image_sources', 'merged'
    
    -- Status tracking
    status VARCHAR(50) NOT NULL,  -- 'uploading', 'processing', 'completed', 'failed'
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    
    -- User info
    created_by VARCHAR(255) NOT NULL,
    
    -- File metadata
    file_count INTEGER DEFAULT 0,
    file_size_mb DECIMAL(10,2),
    files JSONB,  -- Array of file names with sizes
    
    -- Extraction results metadata (summary stats)
    node_count INTEGER,
    edge_count INTEGER,
    confidence INTEGER,  -- 0-100 confidence score from AI model
    source_product VARCHAR(100),  -- Oracle, PostgreSQL, Power BI, etc.
    country VARCHAR(100),  -- Country from request headers (geo-location)
    
    -- Model info
    model_name VARCHAR(255),
    strategy VARCHAR(50),
    processing_time_seconds DECIMAL(10,2),
    
    -- POINTERS to Volume files (NOT the content!)
    input_path VARCHAR(500),         -- Path to uploaded files in Volume
    result_file_path VARCHAR(500),   -- Path to extraction result JSON in Volume
    
    -- Additional metadata
    error_message TEXT,
    metadata JSONB,
    
    -- Constraints
    CONSTRAINT valid_source_type CHECK (source_type IN ('sql_sources', 'non_sql_sources', 'image_sources', 'databricks_catalog', 'merged')),
    CONSTRAINT valid_status CHECK (status IN ('uploading', 'processing', 'completed', 'failed')),
    CONSTRAINT fk_extraction_usecase FOREIGN KEY (usecase_id) 
        REFERENCES usecases(usecase_id) 
        ON DELETE CASCADE
        ON UPDATE CASCADE
);

-- Critical indexes for fast extraction queries
CREATE INDEX IF NOT EXISTS idx_extraction_usecase ON extractions(usecase_id);
CREATE INDEX IF NOT EXISTS idx_extraction_bu ON extractions(bu_id);
CREATE INDEX IF NOT EXISTS idx_extraction_customer ON extractions(customer_id);
CREATE INDEX IF NOT EXISTS idx_extraction_source_type ON extractions(source_type);
CREATE INDEX IF NOT EXISTS idx_extraction_status ON extractions(status);
CREATE INDEX IF NOT EXISTS idx_extraction_created_at ON extractions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_extraction_created_by ON extractions(created_by);
CREATE INDEX IF NOT EXISTS idx_extraction_completed_at ON extractions(completed_at DESC) WHERE completed_at IS NOT NULL;

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_extraction_usecase_source ON extractions(usecase_id, source_type);
CREATE INDEX IF NOT EXISTS idx_extraction_customer_source ON extractions(customer_id, source_type);
CREATE INDEX IF NOT EXISTS idx_extraction_status_created ON extractions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_extraction_customer_status ON extractions(customer_id, status);

-- Comment on table
COMMENT ON TABLE extractions IS 'Metadata for all extractions. Actual data files are in Unity Catalog Volumes. Enables fast queries without scanning files.';

-- ============================================================================
-- User Roles and Permissions Table (Future Phase)
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_roles (
    user_id VARCHAR(255) NOT NULL,
    role VARCHAR(100) NOT NULL,  -- 'admin', 'customer_admin', 'bu_admin', 'contributor', 'viewer'
    resource_type VARCHAR(50) NOT NULL,  -- 'customer', 'bu', 'usecase'
    resource_id VARCHAR(255) NOT NULL,
    permissions TEXT[] NOT NULL,  -- ['read', 'write', 'admin', 'delete']
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP,
    active BOOLEAN DEFAULT TRUE,
    PRIMARY KEY (user_id, resource_type, resource_id, role)
);

-- Indexes for permission lookups
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id) WHERE active = TRUE;
CREATE INDEX IF NOT EXISTS idx_user_roles_resource ON user_roles(resource_type, resource_id) WHERE active = TRUE;
CREATE INDEX IF NOT EXISTS idx_user_roles_expires ON user_roles(expires_at) WHERE expires_at IS NOT NULL;

-- Comment on table
COMMENT ON TABLE user_roles IS 'Role-based access control. Enables customer/BU/usecase-level permissions (Phase 2).';

-- ============================================================================
-- Activity Log Table (Optional but Recommended)
-- ============================================================================
CREATE TABLE IF NOT EXISTS activity_log (
    log_id SERIAL PRIMARY KEY,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    user_id VARCHAR(255) NOT NULL,
    action VARCHAR(100) NOT NULL,  -- 'create', 'update', 'delete', 'upload', 'extract'
    resource_type VARCHAR(50) NOT NULL,  -- 'customer', 'bu', 'usecase', 'extraction'
    resource_id VARCHAR(255) NOT NULL,
    details JSONB,
    ip_address VARCHAR(45),  -- IPv4 or IPv6
    user_agent TEXT
);

-- Indexes for activity queries
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_timestamp ON activity_log(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_activity_resource ON activity_log(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_activity_action ON activity_log(action);

-- Comment on table
COMMENT ON TABLE activity_log IS 'Audit log for all user actions. Enables compliance and debugging.';

-- ============================================================================
-- Functions and Triggers
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers to auto-update updated_at
CREATE TRIGGER update_customers_updated_at BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_business_units_updated_at BEFORE UPDATE ON business_units
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_usecases_updated_at BEFORE UPDATE ON usecases
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_extractions_updated_at BEFORE UPDATE ON extractions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Views for Common Queries
-- ============================================================================

-- View: Full hierarchy with extraction counts
CREATE OR REPLACE VIEW v_hierarchy_summary AS
SELECT 
    c.customer_id,
    c.customer_name,
    c.industry,
    c.region,
    c.active AS customer_active,
    b.bu_id,
    b.bu_name,
    b.active AS bu_active,
    u.usecase_id,
    u.usecase_name,
    u.usecase_description,
    u.tags,
    u.active AS usecase_active,
    COUNT(e.session_id) AS extraction_count,
    COUNT(CASE WHEN e.status = 'completed' THEN 1 END) AS completed_count,
    COUNT(CASE WHEN e.status = 'failed' THEN 1 END) AS failed_count,
    MAX(e.created_at) AS last_extraction_date
FROM customers c
LEFT JOIN business_units b ON c.customer_id = b.customer_id
LEFT JOIN usecases u ON b.bu_id = u.bu_id
LEFT JOIN extractions e ON u.usecase_id = e.usecase_id
GROUP BY 
    c.customer_id, c.customer_name, c.industry, c.region, c.active,
    b.bu_id, b.bu_name, b.active,
    u.usecase_id, u.usecase_name, u.usecase_description, u.tags, u.active
ORDER BY c.customer_name, b.bu_name, u.usecase_name;

COMMENT ON VIEW v_hierarchy_summary IS 'Complete hierarchy with extraction counts. Use for navigation UI.';

-- View: Recent extractions with full context
CREATE OR REPLACE VIEW v_recent_extractions AS
SELECT 
    e.session_id,
    e.source_type,
    e.status,
    e.created_at,
    e.created_by,
    e.file_count,
    e.node_count,
    e.edge_count,
    e.model_name,
    e.processing_time_seconds,
    u.usecase_id,
    u.usecase_name,
    b.bu_id,
    b.bu_name,
    c.customer_id,
    c.customer_name
FROM extractions e
JOIN usecases u ON e.usecase_id = u.usecase_id
JOIN business_units b ON e.bu_id = b.bu_id
JOIN customers c ON e.customer_id = c.customer_id
ORDER BY e.created_at DESC
LIMIT 100;

COMMENT ON VIEW v_recent_extractions IS 'Most recent extractions with full hierarchy context. Use for history pages.';

-- ============================================================================
-- Initial Data (Optional - for testing)
-- ============================================================================

-- Insert default customer for migration (if not exists)
INSERT INTO customers (customer_id, customer_name, industry, region, created_by, metadata)
VALUES ('legacy_organization', 'Legacy Organization', 'Internal', 'Global', 'system', '{"migrated": true}'::jsonb)
ON CONFLICT (customer_id) DO NOTHING;

-- Insert default BU for migration
INSERT INTO business_units (bu_id, bu_name, customer_id, description, created_by)
VALUES ('default_department', 'Default Department', 'legacy_organization', 'Default business unit for migrated data', 'system')
ON CONFLICT (bu_id) DO NOTHING;

-- Insert default usecase for migration
INSERT INTO usecases (usecase_id, usecase_name, usecase_description, bu_id, customer_id, created_by, tags, expected_sources)
VALUES (
    'migrated_extractions',
    'Migrated Extractions',
    'Extractions migrated from flat structure',
    'default_department',
    'legacy_organization',
    'system',
    ARRAY['migrated', 'legacy'],
    ARRAY['sql_sources', 'non_sql_sources', 'image_sources']
)
ON CONFLICT (usecase_id) DO NOTHING;

-- ============================================================================
-- Grants (Execute after schema creation)
-- ============================================================================

-- Note: Grants are managed by Databricks Unity Catalog integration
-- The app service principal will automatically have access to Lakebase tables
-- through Unity Catalog permissions

-- ============================================================================
-- Schema Version
-- ============================================================================

-- Table to track schema version
CREATE TABLE IF NOT EXISTS schema_version (
    version INTEGER PRIMARY KEY,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    description TEXT
);

-- Insert current version
INSERT INTO schema_version (version, description)
VALUES (1, 'Initial schema for hierarchical multi-tenant architecture')
ON CONFLICT (version) DO NOTHING;

COMMENT ON TABLE schema_version IS 'Tracks database schema version for migrations.';

-- ============================================================================
-- Security Framework Schema (Version 2)
-- Based on Anthropic's Prompt Injection Defense Guidelines + OWASP LLM Top 10
-- ============================================================================

-- ============================================================================
-- Rate Limits Table
-- ============================================================================
-- Tracks user actions for rate limiting
-- Uses window-based tracking (last N minutes)
CREATE TABLE IF NOT EXISTS rate_limits (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    action_type VARCHAR(50) NOT NULL,  -- 'extraction', 'upload', 'api_call'
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB,  -- Optional details like session_id, file_size, etc.
    
    CONSTRAINT valid_action_type CHECK (action_type IN ('extraction', 'upload', 'api_call', 'merge'))
);

-- Indexes for fast rate limit queries (time-based window lookups)
CREATE INDEX IF NOT EXISTS idx_rate_limits_user_action ON rate_limits(user_id, action_type, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limits_timestamp ON rate_limits(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limits_user ON rate_limits(user_id);

-- Comment
COMMENT ON TABLE rate_limits IS 'Tracks user actions for rate limiting. Query by user_id and time window to enforce limits.';

-- ============================================================================
-- Security Events Table
-- ============================================================================
-- Comprehensive audit log for all security events
-- Based on OWASP LLM Top 10 and Anthropic guidelines
CREATE TABLE IF NOT EXISTS security_events (
    event_id SERIAL PRIMARY KEY,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Event classification
    event_type VARCHAR(100) NOT NULL,  -- 'INJECTION_ATTEMPT', 'RATE_LIMIT_EXCEEDED', etc.
    severity VARCHAR(20) NOT NULL,  -- 'INFO', 'WARNING', 'ERROR', 'CRITICAL'
    
    -- User context
    user_id VARCHAR(255) NOT NULL,
    session_id VARCHAR(255),
    ip_address VARCHAR(45),
    
    -- Resource context
    resource_type VARCHAR(50),  -- 'file', 'extraction', 'api_endpoint'
    resource_id VARCHAR(255),
    
    -- Event details
    description TEXT,
    details JSONB,  -- Flexible field for event-specific data
    
    -- Action taken
    action_taken VARCHAR(100),  -- 'LOGGED', 'BLOCKED', 'REJECTED', 'ALLOWED_WITH_WARNING'
    
    -- Pattern matching (for injection detection)
    matched_patterns TEXT[],  -- Array of regex patterns that matched
    
    CONSTRAINT valid_severity CHECK (severity IN ('INFO', 'WARNING', 'ERROR', 'CRITICAL'))
);

-- Indexes for fast security event queries
CREATE INDEX IF NOT EXISTS idx_security_events_timestamp ON security_events(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_user ON security_events(user_id);
CREATE INDEX IF NOT EXISTS idx_security_events_type ON security_events(event_type);
CREATE INDEX IF NOT EXISTS idx_security_events_severity ON security_events(severity);
CREATE INDEX IF NOT EXISTS idx_security_events_session ON security_events(session_id) WHERE session_id IS NOT NULL;

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_security_events_user_time ON security_events(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_type_time ON security_events(event_type, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_severity_time ON security_events(severity, timestamp DESC) WHERE severity IN ('ERROR', 'CRITICAL');

-- Comment
COMMENT ON TABLE security_events IS 'Comprehensive security audit log. Tracks injection attempts, rate limits, validation failures, and all security-related events.';

-- ============================================================================
-- Input Validation Cache Table (Optional - Performance Optimization)
-- ============================================================================
-- Caches validation results for files to avoid re-scanning
-- Useful if same files are uploaded multiple times
CREATE TABLE IF NOT EXISTS validation_cache (
    file_hash VARCHAR(64) PRIMARY KEY,  -- SHA-256 hash of file content
    file_name VARCHAR(255),
    file_size INTEGER,
    file_type VARCHAR(50),  -- 'sql', 'json', 'image'
    
    -- Validation results
    is_suspicious BOOLEAN NOT NULL,
    matched_patterns TEXT[],
    validation_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Metadata
    validated_by VARCHAR(255),  -- User who first uploaded this file
    validation_time_ms INTEGER,  -- How long validation took
    
    -- Expiry
    expires_at TIMESTAMP  -- Cache expiration (e.g., 7 days)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_validation_cache_expires ON validation_cache(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_validation_cache_timestamp ON validation_cache(validation_timestamp DESC);

-- Comment
COMMENT ON TABLE validation_cache IS 'Caches file validation results to avoid re-scanning identical files. Improves performance.';

-- ============================================================================
-- Security Metrics View
-- ============================================================================
-- Pre-aggregated metrics for admin dashboard
CREATE OR REPLACE VIEW v_security_metrics AS
SELECT 
    -- Time period (last 24 hours)
    'last_24h' AS time_period,
    
    -- Total events
    COUNT(*) AS total_events,
    
    -- By severity
    COUNT(*) FILTER (WHERE severity = 'INFO') AS info_count,
    COUNT(*) FILTER (WHERE severity = 'WARNING') AS warning_count,
    COUNT(*) FILTER (WHERE severity = 'ERROR') AS error_count,
    COUNT(*) FILTER (WHERE severity = 'CRITICAL') AS critical_count,
    
    -- By event type
    COUNT(*) FILTER (WHERE event_type = 'INJECTION_ATTEMPT') AS injection_attempts,
    COUNT(*) FILTER (WHERE event_type = 'RATE_LIMIT_EXCEEDED') AS rate_limit_violations,
    COUNT(*) FILTER (WHERE event_type = 'VALIDATION_FAILURE') AS validation_failures,
    COUNT(*) FILTER (WHERE event_type = 'UNAUTHORIZED_ACCESS') AS unauthorized_access,
    COUNT(*) FILTER (WHERE event_type = 'LARGE_FILE_UPLOAD') AS large_file_uploads,
    
    -- Unique users affected
    COUNT(DISTINCT user_id) AS affected_users,
    
    -- Time range
    MIN(timestamp) AS earliest_event,
    MAX(timestamp) AS latest_event
FROM security_events
WHERE timestamp > NOW() - INTERVAL '24 hours';

COMMENT ON VIEW v_security_metrics IS 'Pre-aggregated security metrics for last 24 hours. Used by admin dashboard.';

-- ============================================================================
-- Recent Security Events View
-- ============================================================================
-- Most recent security events with context
CREATE OR REPLACE VIEW v_recent_security_events AS
SELECT 
    e.event_id,
    e.timestamp,
    e.event_type,
    e.severity,
    e.user_id,
    e.session_id,
    e.description,
    e.action_taken,
    e.matched_patterns,
    e.details,
    -- Add usecase context if available
    uc.usecase_name,
    bu.bu_name,
    c.customer_name
FROM security_events e
LEFT JOIN extractions ex ON e.session_id = ex.session_id
LEFT JOIN usecases uc ON ex.usecase_id = uc.usecase_id
LEFT JOIN business_units bu ON uc.bu_id = bu.bu_id
LEFT JOIN customers c ON bu.customer_id = c.customer_id
ORDER BY e.timestamp DESC
LIMIT 100;

COMMENT ON VIEW v_recent_security_events IS 'Most recent security events with full context. Used by admin dashboard.';

-- ============================================================================
-- Rate Limit Status View
-- ============================================================================
-- Current rate limit usage per user (last hour)
CREATE OR REPLACE VIEW v_rate_limit_status AS
SELECT 
    user_id,
    action_type,
    COUNT(*) AS action_count,
    MIN(timestamp) AS first_action,
    MAX(timestamp) AS last_action,
    -- Time window
    NOW() - INTERVAL '1 hour' AS window_start,
    NOW() AS window_end
FROM rate_limits
WHERE timestamp > NOW() - INTERVAL '1 hour'
GROUP BY user_id, action_type
ORDER BY user_id, action_type;

COMMENT ON VIEW v_rate_limit_status IS 'Current rate limit usage per user in last hour. Used for enforcement and monitoring.';

-- ============================================================================
-- Cleanup Functions (for maintenance)
-- ============================================================================
-- Function to clean up old rate limit records (keep last 7 days only)
CREATE OR REPLACE FUNCTION cleanup_old_rate_limits()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM rate_limits
    WHERE timestamp < NOW() - INTERVAL '7 days';
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_old_rate_limits IS 'Deletes rate_limits records older than 7 days. Run daily via scheduled job.';

-- Function to clean up old security events (keep last 90 days only)
CREATE OR REPLACE FUNCTION cleanup_old_security_events()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM security_events
    WHERE timestamp < NOW() - INTERVAL '90 days'
    AND severity NOT IN ('ERROR', 'CRITICAL');  -- Keep serious events forever
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_old_security_events IS 'Deletes low-severity security_events older than 90 days. Keeps ERROR/CRITICAL forever.';

-- ============================================================================
-- Security Framework Configuration Table
-- ============================================================================
-- Stores configuration for security framework
CREATE TABLE IF NOT EXISTS security_config (
    config_key VARCHAR(100) PRIMARY KEY,
    config_value TEXT NOT NULL,
    description TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(255)
);

-- Insert default configuration
INSERT INTO security_config (config_key, config_value, description, updated_by) VALUES
('rate_limit_extractions_per_hour', '10', 'Maximum extractions per user per hour', 'system'),
('rate_limit_uploads_per_hour', '50', 'Maximum file uploads per user per hour', 'system'),
('rate_limit_api_calls_per_hour', '100', 'Maximum API calls per user per hour', 'system'),
('max_file_size_mb', '10', 'Maximum file size in MB', 'system'),
('max_total_size_mb', '50', 'Maximum total upload size in MB per extraction', 'system'),
('max_nodes_per_extraction', '10000', 'Maximum nodes allowed in extraction output', 'system'),
('max_edges_per_extraction', '50000', 'Maximum edges allowed in extraction output', 'system'),
('injection_detection_enabled', 'true', 'Enable prompt injection detection', 'system'),
('injection_block_threshold', '3', 'Number of patterns to trigger blocking (0 = log only)', 'system'),
('framework_version', '1.0.0', 'Security framework version', 'system'),
('framework_standard', 'Anthropic Prompt Injection Defense + OWASP LLM Top 10', 'Framework standard followed', 'system')
ON CONFLICT (config_key) DO NOTHING;

COMMENT ON TABLE security_config IS 'Configuration for security framework. Modify values to adjust limits and thresholds.';

-- ============================================================================
-- Schema Version Update for Security Framework
-- ============================================================================
INSERT INTO schema_version (version, description)
VALUES (2, 'Security framework: rate_limits, security_events, validation_cache, security_config (Anthropic + OWASP LLM)')
ON CONFLICT (version) DO NOTHING;

