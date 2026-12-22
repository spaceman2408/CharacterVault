FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build:site

FROM nginx:1.27-alpine
RUN apk add --no-cache nodejs
COPY relay/local.mjs relay/docker.mjs /relay/
COPY --from=build /app/node_modules/ws /relay/node_modules/ws
COPY --chmod=755 docker/40-companion-relay.sh /docker-entrypoint.d/
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
