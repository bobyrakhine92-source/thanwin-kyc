# NestJS KYC System

A comprehensive, industry-standard KYC (Know Your Customer) system built with NestJS for Canadian compliance, featuring document upload, OCR processing, compliance screening, and risk assessment.

## Features

### 🔐 User Management & Authentication
- Secure user registration with encrypted data storage
- JWT-based authentication with role-based access control (RBAC)
- Password hashing with bcrypt
- Email verification and account management

### 📄 Document Management
- Secure document upload to AWS S3 (Canadian region)
- Support for Passport, Driver's License, Utility Bills, Bank Statements, and Selfies
- File validation (type, size limits up to 10MB)
- Server-side encryption (AES-256)
- Signed URLs for secure document access
- Image processing and optimization with Sharp

### 🔍 OCR Processing
- Tesseract.js integration for text extraction
- Canadian document format recognition
- Data extraction for:
  - Full Name
  - Date of Birth
  - ID Numbers
  - Expiry Dates
  - Province/Country information
- Confidence scoring and validation
- Automatic flagging of inconsistencies

### ⚖️ Compliance & Screening
- PEP (Politically Exposed Persons) screening
- Sanctions list screening (UN, OFAC, FINTRAC)
- Document expiry validation
- Risk scoring algorithm
- Fuzzy string matching for name comparison
- Configurable risk thresholds

### 🔄 KYC Workflow
Complete status flow: `PENDING → OCR_PENDING → OCR_VERIFIED → COMPLIANCE_PENDING → MANUAL_REVIEW → VERIFIED → REJECTED`

### 👤 Face Verification (Optional)
- Selfie comparison with document photos
- Liveness detection capabilities
- Face recognition using face-api.js

### 📊 Admin Dashboard
- Manual review interface
- Compliance officer tools
- Application approval/rejection
- Risk assessment override
- Audit trail viewing

### 📝 Audit & Logging
- Comprehensive audit trail
- All user actions logged
- Compliance action tracking
- Data retention for 5-7 years
- System-generated logs

### 🛡️ Security & Compliance
- FINTRAC and PIPEDA compliance
- AES-256 encryption for sensitive data
- HTTPS enforcement
- Rate limiting and throttling
- Input validation and sanitization
- SQL injection prevention
- XSS protection with Helmet

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 15+
- Redis 7+
- AWS S3 bucket (Canadian region)

### Installation

1. **Clone the repository:**
```bash
git clone <repository-url>
cd nestjs-kyc-system
```

2. **Install dependencies:**
```bash
npm install
```

3. **Set up environment variables:**
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. **Start services with Docker:**
```bash
docker-compose up -d
```

5. **Run database migrations:**
```bash
npm run migration:run
```

6. **Start the application:**
```bash
npm run start:dev
```

## Environment Configuration

### Required Environment Variables

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=kyc_user
DB_PASSWORD=kyc_password
DB_NAME=kyc_database

# JWT & Security
JWT_SECRET=your-super-secret-jwt-key
ENCRYPTION_KEY=your-32-character-encryption-key

# AWS S3 (Canadian region)
AWS_ACCESS_KEY_ID=your-aws-access-key-id
AWS_SECRET_ACCESS_KEY=your-aws-secret-access-key
AWS_REGION=ca-central-1
AWS_S3_BUCKET_NAME=your-kyc-documents-bucket
```

## API Documentation

Once the application is running, visit:
- **Swagger UI:** `http://localhost:3000/api/docs`
- **Health Check:** `http://localhost:3000/health`

## Architecture

### Modules

1. **UserModule** - User registration, authentication, profile management
2. **AuthModule** - JWT authentication, login, token management
3. **KycModule** - KYC application workflow, status management
4. **FileModule** - Document upload, S3 integration, file processing
5. **OcrModule** - Tesseract.js integration, text extraction
6. **ComplianceModule** - PEP/sanctions screening, risk assessment
7. **AuditModule** - Comprehensive logging, audit trails
8. **AdminModule** - Administrative functions, manual review

### Database Schema

- **users** - User accounts with encrypted PII
- **kyc_applications** - KYC application tracking
- **kyc_documents** - Document metadata and S3 references
- **compliance_checks** - Screening results and risk scores
- **watchlist_entries** - PEP and sanctions lists
- **audit_logs** - Complete audit trail

## Security Features

### Data Protection
- **Encryption at Rest:** AES-256 encryption for sensitive fields
- **Encryption in Transit:** HTTPS enforcement, TLS 1.3
- **Key Management:** Secure environment variable storage
- **Data Anonymization:** Configurable data retention policies

### Access Control
- **Authentication:** JWT with configurable expiration
- **Authorization:** Role-based permissions (USER, ADMIN, COMPLIANCE_OFFICER, REVIEWER)
- **Rate Limiting:** Configurable request throttling
- **Input Validation:** Comprehensive DTO validation

### Audit & Compliance
- **Complete Audit Trail:** All actions logged with metadata
- **Data Retention:** Configurable retention periods
- **Compliance Reporting:** FINTRAC and PIPEDA alignment
- **Privacy Controls:** GDPR-style data subject rights

## Testing

```bash
# Unit tests
npm run test

# Integration tests
npm run test:e2e

# Coverage report
npm run test:cov
```

## Production Deployment

### Docker Production

```bash
# Build production image
docker build -t kyc-system:latest .

# Run with production compose
docker-compose -f docker-compose.prod.yml up -d
```

### Security Checklist

- [ ] Change all default passwords and secrets
- [ ] Configure SSL/TLS certificates
- [ ] Set up proper firewall rules
- [ ] Enable database SSL connections
- [ ] Configure log rotation
- [ ] Set up monitoring and alerting
- [ ] Implement backup and recovery procedures
- [ ] Review and test disaster recovery plan

### Monitoring

- **Health Checks:** Built-in health endpoint
- **Metrics:** Performance and error tracking
- **Logging:** Structured JSON logging with Winston
- **Audit Reports:** Compliance and security reporting

## Canadian Compliance

### FINTRAC Compliance
- Customer identification and verification
- Record keeping requirements
- Suspicious transaction monitoring
- Large cash transaction reporting

### PIPEDA Compliance
- Privacy impact assessment
- Consent management
- Data subject access rights
- Breach notification procedures

## Contributing

1. Fork the repository
2. Create a feature branch
3. Commit changes with descriptive messages
4. Add tests for new functionality
5. Submit a pull request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

For support and questions:
- Create an issue in the repository
- Review the API documentation
- Check the troubleshooting guide

---

**Note:** This system is designed for Canadian compliance requirements. Ensure you review and adapt the implementation for your specific jurisdictional needs.