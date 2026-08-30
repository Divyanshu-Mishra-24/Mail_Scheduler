# Scheduled Email System Prototype

This project is a working prototype for a scheduled email management app based on the supplied SRS and design document.

## Stack
- Express.js API
- Redis + BullMQ
- PostgreSQL database for durable persistence
- React frontend
- Nodemailer + Ethereal SMTP for demo email delivery

## Prerequisites
- Node.js 18+
- Redis running locally on port 6379
- PostgreSQL server running locally or in a cloud instance

## PostgreSQL setup
For local development, use the PostgreSQL settings in `.env`:

```env
PGHOST=127.0.0.1
PGPORT=5432
PGUSER=postgres
PGPASSWORD=your_postgres_password
PGDATABASE=scheduled_emails
```

If PostgreSQL is installed directly, create the database if it does not exist:

```sql
CREATE DATABASE scheduled_emails;
```

## Run PostgreSQL and Redis with Docker
Docker is only needed locally. It provides the same PostgreSQL and Redis dependencies without installing either service directly on Windows:

```bash
docker compose up -d
```

Copy `.env.example` to `.env` before starting the app. The compose file creates the `scheduled_emails` database with the development password shown in that example.

To stop the local services:

```bash
docker compose down
```

## Install dependencies
```bash
npm install
```

## Run the app
Start the API and worker together:
```bash
npm run dev
```

Then open the frontend in a browser:
```bash
npm run build
```
Then visit:
```text
http://localhost:5173
```

## Deploy on Render
The repository includes `render.yaml` with a web service for the API/frontend and a background worker for BullMQ. Add the managed PostgreSQL `DATABASE_URL`, Redis `REDIS_URL`, and SMTP values in Render, then create the services from the blueprint.

Do not use the local Docker PostgreSQL container as Render production storage. Use a managed PostgreSQL provider and managed Redis, then enter the PostgreSQL `DATABASE_URL` and Redis connection values in both Render services. Render supplies `PORT` automatically.

The web service runs `npm ci && npm run render-build` during deployment and `npm start` at runtime. The worker runs `npm ci` and `npm run worker`.

## API endpoints
- GET /api/health
- GET /api/emails
- GET /api/emails/:id
- POST /api/emails
- DELETE /api/emails/:id

## Notes
The application stores scheduled email records in PostgreSQL and uses BullMQ with Redis for delayed job scheduling.

This is designed as a demo, not a production-grade system. It demonstrates scheduling, asynchronous processing, and queue-based delivery.
