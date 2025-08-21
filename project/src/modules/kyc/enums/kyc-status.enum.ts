export enum KycStatus {
  PENDING = 'pending',
  DOCUMENTS_REQUIRED = 'documents_required',
  OCR_PENDING = 'ocr_pending',
  OCR_VERIFIED = 'ocr_verified',
  COMPLIANCE_PENDING = 'compliance_pending',
  MANUAL_REVIEW = 'manual_review',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
}