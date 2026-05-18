# Event Management App

A minimal React + REST + PostgreSQL application for managing events, venues, and artists.

## Prerequisites

- **Node.js** 18 or later
- **PostgreSQL** 14 or later

## Setup

### 1. Database

Create the database and run schema scripts in order:

```bash
createdb eventmgmt

# Run schema scripts in dependency order:
psql eventmgmt -f databaseScripts/venues.sql
psql eventmgmt -f databaseScripts/artists.sql
psql eventmgmt -f databaseScripts/events.sql
psql eventmgmt -f databaseScripts/event_artists.sql

# `event_artists` rows link an event to artists; each row has an auto-generated UUID primary key.
# Create the event in `events` first, then insert lineup rows with that `event_id`.

# Seed sample data
psql eventmgmt -f databaseScripts/seed.sql
```

### 2. Environment

Copy the example env file and edit for your setup:

```bash
cp server/.env.example server/.env
```

Edit `server/.env` with your PostgreSQL credentials:
- `DATABASE_URL` — e.g. `postgresql://user:password@localhost:5432/eventmgmt`
- `PORT` — API server port (default: 3001)

### 3. Install Dependencies

This repo uses **npm workspaces**. From the repository root, install everything with a single command:

```bash
npm install
```

(`npm run install:all` is the same as `npm install`.)

### 4. Run the Application

**Option A: Run from root (both client and server)**

```bash
npm run dev
```

**Option B: Run separately (from root, no `cd` required)**

```bash
# Terminal 1 - API server
npm run dev -w eventmgmt-server

# Terminal 2 - React app
npm run dev -w eventmgmt-client
```

**Option C: Run from each package directory**

```bash
cd server && npm run dev
cd client && npm run dev
```

- **API:** http://localhost:3001
- **Client:** http://localhost:5173

**Production-style commands from root**

```bash
npm run build    # Vite build for the client workspace
npm run start    # Node server (non-watch) for the API
```

## Project Structure

```
├── client/          # React (Vite) frontend (npm workspace: eventmgmt-client)
├── server/          # Express REST API (npm workspace: eventmgmt-server)
├── databaseScripts/ # PostgreSQL schema and seed
└── README.md
```

## API Endpoints

- `GET /api/health` — Health check
- `GET /api/venues` — List all venues
