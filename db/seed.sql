INSERT INTO approved_functions (name, category, required_params, description) VALUES
  ('validate_iban', 'domain', ARRAY['ibanField'], 'Validates IBAN format and checksum for European transfers'),
  ('check_kyc_status', 'domain', ARRAY['customerId'], 'Verifies customer KYC compliance before account action'),
  ('send_audit_event', 'generic', ARRAY['eventType', 'severity'], 'Emits a structured compliance audit log'),
  ('notify_user_email', 'generic', ARRAY['recipientField', 'templateId'], 'Triggers a transactional email notification'),
  ('flag_manual_review', 'domain', ARRAY['reason'], 'Routes high-risk transactions to compliance operations')
ON CONFLICT (name) DO NOTHING;
