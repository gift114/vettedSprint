# Module 0 - Backend Foundation Handover

## Status

Backend foundation implemented and tested.

## Repository

https://github.com/Abiamahladi/skills-assessment-backend

## Technology Stack

- Node.js 24
- Express.js
- PostgreSQL 16
- Knex.js
- ImageKit private file storage
- Docker Compose
- Joi validation
- Pino logging
- Helmet and CORS
- Swagger and OpenAPI
- Node.js Test Runner and Supertest
- ESLint and Prettier
- GitHub Actions

## Completed Infrastructure

- Modular project architecture
- Centralized environment validation
- Database connectivity
- Database migration infrastructure
- Private file upload and signed URL generation
- Centralized error handling
- Request validation
- API rate limiting
- Health and readiness monitoring
- Interactive API documentation
- Automated testing
- Continuous integration

## Local Setup

1. Clone the repository.
2. Install Node.js using nvm use.
3. Run npm ci.
4. Copy .env.example to .env.
5. Configure database and ImageKit credentials.
6. Run docker compose up -d.
7. Run npm run db:migrate.
8. Run npm run dev.

Never commit environment credentials.

## Available Endpoints

| Method | Endpoint       | Purpose               |
| ------ | -------------- | --------------------- |
| GET    | /              | Backend information   |
| GET    | /api/v1        | Versioned API         |
| GET    | /health        | Application health    |
| GET    | /health/live   | Liveness              |
| GET    | /health/ready  | Dependency readiness  |
| GET    | /api/docs/     | Swagger UI            |
| GET    | /api/docs.json | OpenAPI specification |

## Quality Checks

- npm run format:check
- npm run lint
- npm test
- npm audit

## Verified Results

- 70 automated tests passed.
- Zero ESLint errors.
- Zero reported dependency vulnerabilities.
- Prettier formatting passed.
- GitHub Actions CI passed.
- Private file storage tested successfully.

## Developer Workflow

1. Pull the latest main branch.
2. Create a feature branch.
3. Implement the assigned module.
4. Add automated tests.
5. Update the OpenAPI specification.
6. Run all quality checks.
7. Push the feature branch.
8. Open a pull request.
9. Obtain review and merge.
10. Document the handover.

## Next Module

Module 1 - Accounts and Access Control.

## Outstanding Items

- Free cloud deployment.
- Automated continuous deployment.
- Hosted database connectivity verification.
- Full OpenAPI specification validation.
- Production storage authorization and file validation.
- Production security hardening.
- Branch protection enforcement verification.

## Hosting Constraint

Use free hosting and storage services without
mandatory payment card requirements.

Do not introduce paid services without approval.
