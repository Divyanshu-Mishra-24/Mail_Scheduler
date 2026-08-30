# Scheduled Email System Prototype

This project is a working prototype for a scheduled email management app based on the supplied SRS and design document.

## Stack
- Express.js API
- Redis + BullMQ
- MySQL database for durable persistence
- React frontend
- Nodemailer + Ethereal SMTP for demo email delivery

## Prerequisites
- Node.js 18+
- Redis running locally on port 6379
- MySQL server running locally or in a cloud instance

## MySQL setup
Create a MySQL database and update the variables in the `.env` file:

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_mysql_password
MYSQL_DATABASE=scheduled_emails
```

Then create the database if it doesn't exist:

```sql
CREATE DATABASE scheduled_emails;
```

## Start Redis
On macOS/Linux:
```bash
redis-server
```

On Windows, start Redis from your installation or use a local Redis service.

## Run MySQL and Redis with Docker
Docker is only needed locally. It provides the same MySQL and Redis dependencies without installing either service directly on Windows:

```bash
docker compose up -d
```

Copy `.env.example` to `.env` before starting the app. The compose file creates the `scheduled_emails` database with the development password shown in that example.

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
The repository includes `render.yaml` with a web service for the API/frontend and a background worker for BullMQ. Add the Redis, MySQL, and SMTP environment values in Render, then create the services from the blueprint.

Do not use the local Docker MySQL container as Render production storage. Use a managed MySQL provider and managed Redis, then enter their connection values in both Render services. Render supplies `PORT` automatically.

The web service runs `npm ci && npm run render-build` during deployment and `npm start` at runtime. The worker runs `npm ci` and `npm run worker`.

## API endpoints
- GET /api/health
- GET /api/emails
- GET /api/emails/:id
- POST /api/emails
- DELETE /api/emails/:id

## Notes
The application stores scheduled email records in MySQL and uses BullMQ with Redis for delayed job scheduling.

This is designed as a demo, not a production-grade system. It demonstrates scheduling, asynchronous processing, and queue-based delivery.
