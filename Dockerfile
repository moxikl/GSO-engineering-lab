FROM node:24.18.0-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci
COPY tsconfig.base.json ./
COPY apps ./apps
# Build the web bundle into the image. Without this the container can only run
# `vite dev` (no dist/ at all), which is what production was serving until now.
RUN npm run build --workspace @gso/web
EXPOSE 3001 5173
