# Security and privacy notes

This repository is a learning/demo implementation of a healthcare workflow system. It is not certified for clinical use and must not be used with real patient information until a qualified security and privacy review is complete.

## Included controls

- Passwords are stored with BCrypt hashes; plaintext passwords are never returned by the API.
- API access uses signed, expiring JWT bearer tokens.
- Patient users are scoped to the patient profile linked to their account.
- Provider and administrator operations are protected with role checks.
- Patient registration validates email and password input; duplicate records are rejected or linked safely during account activation.
- CORS is restricted to a configured frontend origin.
- Database and JWT secrets are supplied through environment variables in Docker Compose.

## Before production use

- Use HTTPS and a managed secrets store; rotate all credentials.
- Replace schema auto-update with reviewed database migrations.
- Add rate limiting, login throttling, account recovery and audit logging.
- Configure backups, retention, encryption at rest and disaster recovery.
- Review authorization for every endpoint and run dependency/security scans.
- Perform load, penetration, accessibility and privacy testing.
- Integrate a compliant delivery provider before claiming email/SMS notifications; the current reminder system is in-app only.
- Do not treat activity completion or generated summaries as medical diagnosis or treatment recommendations.
