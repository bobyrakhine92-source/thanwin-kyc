-- Enable required PostgreSQL extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create enum types
CREATE TYPE kyc_status AS ENUM (
  'pending',
  'documents_required',
  'ocr_pending',
  'ocr_verified',
  'compliance_pending',
  'manual_review',
  'verified',
  'rejected'
);

CREATE TYPE document_type AS ENUM (
  'passport',
  'drivers_license',
  'utility_bill',
  'bank_statement',
  'selfie'
);

CREATE TYPE risk_level AS ENUM (
  'low',
  'medium',
  'high',
  'very_high'
);

CREATE TYPE user_role AS ENUM (
  'user',
  'admin',
  'compliance_officer',
  'reviewer'
);

-- Create indexes for performance
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_kyc_applications_user_id ON kyc_applications(user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_kyc_applications_status ON kyc_applications(status);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_kyc_documents_application_id ON kyc_documents(kyc_application_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_compliance_checks_application_id ON compliance_checks(kyc_application_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_watchlist_entries_name ON watchlist_entries(name);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_watchlist_entries_list_type ON watchlist_entries(list_type);

-- Set up row-level security (if needed)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE kyc_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE kyc_documents ENABLE ROW LEVEL SECURITY;

-- Create policies for data access control
CREATE POLICY user_own_data ON users FOR ALL USING (id = current_setting('app.current_user_id')::uuid);
CREATE POLICY user_own_kyc ON kyc_applications FOR ALL USING (user_id = current_setting('app.current_user_id')::uuid);

-- Grant permissions
GRANT USAGE ON SCHEMA public TO kyc_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO kyc_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO kyc_user;