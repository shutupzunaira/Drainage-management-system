# Production static build served by Nginx (self-hosted mode; Vercel builds on its own).
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
# The site config is provided as a template by deploy/docker-compose.prod.yml.
EXPOSE 80 443
