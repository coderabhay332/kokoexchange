FROM node:18-alpine

# Set working directory
WORKDIR /app

# Copy package files for the specific service
ARG SERVICE_NAME
COPY ${SERVICE_NAME}/package*.json ./

# Install dependencies (including dev dependencies for build)
RUN npm install

# Copy source code
COPY ${SERVICE_NAME}/ ./${SERVICE_NAME}/
COPY shared-types/ ./shared-types/
COPY db/prisma/ ./${SERVICE_NAME}/prisma/

# Build TypeScript
WORKDIR /app/${SERVICE_NAME}
RUN npx prisma generate || (npm i --no-audit --no-fund && npx prisma generate)
RUN npm run build

# Expose port (will be overridden in docker-compose)
EXPOSE 3000

# Start the application
CMD ["npm", "run", "start"]
