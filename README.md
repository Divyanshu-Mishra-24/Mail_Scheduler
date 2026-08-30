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

## API endpoints
- GET /api/health
- GET /api/emails
- GET /api/emails/:id
- POST /api/emails
- DELETE /api/emails/:id

## Notes
The application stores scheduled email records in MySQL and uses BullMQ with Redis for delayed job scheduling.

This is designed as a demo, not a production-grade system. It demonstrates scheduling, asynchronous processing, and queue-based delivery.
