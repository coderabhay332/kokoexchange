# Docker Setup for Orderbook System

This directory contains the Docker configuration for running all TypeScript services in the orderbook system.

## Services

The docker-compose.yml includes the following services:

- **timescaledb**: PostgreSQL database with TimescaleDB extension
- **redis**: Redis cache and message broker
- **api**: REST API service (port 3000)
- **db**: Database processor service
- **engine**: Trading engine service
- **mm**: Market maker service
- **ws**: WebSocket service (port 3001)

## Prerequisites

- Docker
- Docker Compose

## Running the Services

1. Navigate to the docker directory:
   ```bash
   cd week-2/docker
   ```

2. Start all services:
   ```bash
   docker-compose up --build
   ```

3. To run in detached mode:
   ```bash
   docker-compose up --build -d
   ```

4. To stop all services:
   ```bash
   docker-compose down
   ```

## Service Dependencies

The services are configured with proper dependencies:
- `api` depends on `redis` and `timescaledb`
- `db` depends on `redis` and `timescaledb`
- `engine` depends on `redis`
- `mm` depends on `api`
- `ws` depends on `redis`

## Networking

All services are connected via a custom bridge network (`app-network`) allowing them to communicate using service names as hostnames.

## Ports

- API service: `http://localhost:3000`
- WebSocket service: `ws://localhost:3001`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

## Environment Variables

- `NODE_ENV=production` for all TypeScript services
- `WITH_SNAPSHOT=true` for the engine service
- Database credentials are configured in the timescaledb service

## Building Individual Services

To build a specific service:
```bash
docker-compose build <service-name>
```

To run a specific service:
```bash
docker-compose up <service-name>
```
