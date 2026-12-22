# Patient Wellness Monitoring System

A full-stack Patient Wellness Monitoring System built from the original internship project brief. It supports healthcare teams in maintaining patient profiles, assigning personalized wellness plans, recording daily adherence, managing reminders and reviewing weekly/monthly summaries.

> **Demo and learning project:** This is not a certified clinical system. Do not enter real patient data or use generated summaries to make medical decisions. Review [SECURITY.md](SECURITY.md) before deployment.

## Functional modules

1. **Patient Registration & Profile Management**
   - Patient self-registration and facility staff registration.
   - Personal/contact details, age, date of birth, gender, emergency contact, medical history, allergies and current medications.
   - Profile retrieval by patient ID, updates and soft deactivation; deactivation disables the linked patient login.
   - If a facility creates a patient profile first, the patient can later register with the same email to activate a linked patient login.
2. **Wellness Plan Management**
   - Create and assign custom plans to patients.
   - Built-in frontend templates for balanced wellness, diet, exercise and medication adherence.
   - Activities, category, description and start/end dates; edit, reassign and soft-deactivate plans.
3. **Progress Tracking**
   - Daily completion records for activities belonging to an assigned plan.
   - One record per plan/activity/date; repeat submissions update the existing record.
   - Patient-scoped history and 7/30/90-day style adherence summaries (API supports up to 365 days).
4. **Notifications & Alerts**
   - Provider-created patient reminders for medication, exercise and follow-up activities.
   - Scheduled reminders become visible in the in-app notification feed when due.
   - A nightly job creates provider-only missed-activity alerts for active plans.
   - Patient accounts can only see and mark their own patient-facing notifications.
5. **Reporting & Analytics**
   - Generate weekly and monthly reports per patient.
   - Includes reporting window, total activities, completed activities, completion rate and a concise summary.
   - Dashboard includes a seven-day adherence chart and module-level overview.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite, Axios, Recharts, Lucide React |
| Backend | Java 21, Spring Boot 3.3.5, Spring Web, Spring Data JPA, Bean Validation |
| Security | Spring Security, JWT bearer tokens, BCrypt, role-based access control |
| Database | MySQL 8.4 for Docker; H2 for local development/tests |
| API docs | OpenAPI / Swagger UI |
| Delivery | Docker Compose, Nginx, GitHub Actions CI |

## Roles and access

- **ADMIN:** facility-wide access and doctor account provisioning.
- **DOCTOR:** manage patient profiles, plans, reminders and reports; review patient progress.
- **PATIENT:** access only their own profile, assigned plans, progress and patient-facing notifications.

The first administrator is bootstrapped from environment variables. The administrator provisions doctor accounts through `POST /api/v1/admin/users/doctors`.

## Run the complete application with Docker

Requirements: Docker Engine and Docker Compose v2.

1. Copy `.env.example` to `.env`.
2. Replace every placeholder. Use unique strong database passwords, an `APP_JWT_SECRET` with at least 32 random characters, and an administrator password with at least 12 characters.
3. Start the stack:

   ```bash
   docker compose up --build -d
   ```

4. Open:
   - Frontend: `http://localhost:5173`
   - Backend health: `http://localhost:8080/api/v1/health`
   - Swagger UI: `http://localhost:8080/swagger-ui.html`
5. Sign in using the administrator email/password configured in `.env`. Create doctor accounts from the documented admin API. Patients can create their own accounts from the sign-in screen.

Stop the stack with `docker compose down`. Database data remains in the named `wellness_mysql` volume. To delete demo data as well, run `docker compose down -v` (destructive).

## Run without Docker

### Backend

Requirements: Java 21 and Maven 3.9+.

```bash
cd backend
export APP_JWT_SECRET='replace-with-a-random-secret-at-least-32-characters'
export APP_BOOTSTRAP_ADMIN_EMAIL='admin@example.com'
export APP_BOOTSTRAP_ADMIN_PASSWORD='replace-with-a-long-password'
mvn spring-boot:run
```

The default local profile uses an in-memory H2 database. Data is lost when the process stops. Configure `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` and `DB_DRIVER` to use a persistent MySQL database.

### Frontend

Requirements: Node.js 20+.

```bash
cd frontend
npm install
npm run dev
```

The frontend defaults to `http://localhost:8080/api/v1`. Set `VITE_API_BASE_URL` before building if the API is hosted elsewhere.

## REST API

All routes below are prefixed with `/api/v1`. Protected endpoints require `Authorization: Bearer <accessToken>`.

| Module | Method and route | Access |
|---|---|---|
| Health | `GET /health` | Public |
| Auth | `POST /auth/register`, `POST /auth/login` | Public |
| Admin | `POST /admin/users/doctors`, `GET /admin/users`, `PATCH /admin/users/{id}/enabled` | ADMIN |
| Patients | `POST /patients`, `GET /patients`, `GET /patients/{id}`, `PUT /patients/{id}`, `DELETE /patients/{id}` | ADMIN/DOCTOR; patient can read/update own profile |
| Plans | `POST /plans`, `GET /plans`, `GET /plans/{id}`, `PUT /plans/{id}`, `DELETE /plans/{id}` | ADMIN/DOCTOR; patient can list own plans |
| Progress | `POST /progress`, `GET /progress?patientId=`, `GET /progress/summary/{patientId}` | Own patient data or care team |
| Notifications | `POST /notifications`, `GET /notifications`, `PATCH /notifications/{id}/read` | ADMIN/DOCTOR; patients see own patient-facing notifications |
| Reports | `POST /reports/generate/{patientId}?period=WEEKLY|MONTHLY`, `GET /reports?patientId=`, `GET /reports/{id}` | ADMIN/DOCTOR generate; patient/care team read within scope |

## Tests and CI

Backend unit and application tests are under `backend/src/test`. GitHub Actions runs Maven tests on Java 21 and a production Vite build on Node 22 for pushes and pull requests to `main`/`master`.

Run locally:

```bash
cd backend && mvn test
cd ../frontend && npm install && npm run build
```

## Architecture

```text
React SPA (Vite)
    │ HTTPS/JSON + JWT
    ▼
Spring Boot REST Controllers
    │
    ▼
Service / authorization logic
    │
    ▼
Spring Data JPA repositories
    │
    ▼
MySQL 8.4 (Docker) / H2 (local)
```

## Project structure

```text
patient-wellness-monitoring-system/
├── .github/workflows/ci.yml       # CI pipeline (Maven tests on Java 21 + Vite build on Node 22)
├── backend/
│   ├── Dockerfile                 # Multi-stage Maven + Eclipse Temurin 21 JRE image
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/patientwellness/
│       │   ├── common/            # Health endpoint & global API exception handler
│       │   ├── notification/      # Reminders, scheduled alerts & missed-activity job
│       │   ├── patient/           # Patient registration, profile, medical history, deactivation
│       │   ├── plan/              # Wellness plans, categories, date validation & templates
│       │   ├── progress/          # Daily activity completion, adherence summaries
│       │   ├── report/            # Weekly, monthly & custom reporting analytics
│       │   └── security/          # Spring Security, JWT, BCrypt, RBAC & admin provisioning
│       └── test/java/com/patientwellness/
│           ├── AccessControlServiceTest.java
│           ├── AuthServiceTest.java
│           ├── FullWorkflowIntegrationTest.java
│           ├── PatientProfileServiceTest.java
│           └── PatientWellnessApplicationTests.java
├── frontend/
│   ├── Dockerfile                 # Multi-stage Node 22 build + Nginx 1.27 static server
│   ├── nginx.conf                 # SPA routing + security headers
│   ├── package.json
│   └── src/
│       ├── App.jsx                # Dashboard, Patients, Plans, Progress, Notifications, Reports, Care Team
│       ├── services/api.js        # Axios client with JWT interceptor & 401 session handling
│       └── styles.css
├── docker-compose.yml             # MySQL 8.4 + Spring Boot API + Nginx Frontend
├── .env.example
├── SECURITY.md
└── README.md
```

## Default development configuration

- **Backend port:** `8080` (`PORT` env var)
- **Frontend dev port:** `5173` (`VITE_API_BASE_URL` defaults to `http://localhost:8080/api/v1`)
- **Local database:** In-memory H2 in MySQL compatibility mode (`jdbc:h2:mem:wellness;MODE=MySQL;DB_CLOSE_DELAY=-1`)
- **Docker database:** MySQL 8.4 (`patient_wellness` database, `wellness_user` user)
- **JWT expiration:** 8 hours (`28800` seconds), signed with HMAC-SHA256 (`APP_JWT_SECRET`, min 32 chars)
- **Admin bootstrap:** Set `APP_BOOTSTRAP_ADMIN_EMAIL` and `APP_BOOTSTRAP_ADMIN_PASSWORD` (min 12 chars) on startup

## Production deployment instructions

1. **MySQL Database Hosting** (e.g., Railway, Aiven, AWS RDS, or Azure Database for MySQL 8.4):
   - Provision a managed MySQL 8.4 instance with TLS/SSL enabled.
   - Note the JDBC URL (`jdbc:mysql://<host>:3306/patient_wellness?useSSL=true`), username, and password.
2. **Spring Boot Backend Hosting** (e.g., Render, Railway, or Fly.io using `backend/Dockerfile`):
   - Set environment variables: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DRIVER=com.mysql.cj.jdbc.Driver`, `APP_JWT_SECRET` (32+ random chars), `APP_BOOTSTRAP_ADMIN_EMAIL`, `APP_BOOTSTRAP_ADMIN_PASSWORD`, and `APP_CORS_ALLOWED_ORIGIN=https://<your-frontend-domain>`.
   - Configure health check path `/api/v1/health`.
3. **React Frontend Hosting** (e.g., Vercel, Netlify, or Nginx container):
   - Build command: `npm install && npm run build` (output directory `dist`).
   - Set `VITE_API_BASE_URL=https://<your-backend-domain>/api/v1` before building.

## Current boundaries

- Reminders and missed-activity alerts are delivered in the application's notification feed. Email/SMS/push delivery is not integrated.
- The project targets a single facility in its initial scope; multi-facility tenancy is not implemented.
- The implementation has not been independently load-tested against the 500-concurrent-update target from the design brief.
- Production use requires HTTPS, managed secrets, database migrations, audit logging, rate limiting, backup/restore drills, dependency scanning, penetration testing and a privacy/compliance review. See [SECURITY.md](SECURITY.md).
