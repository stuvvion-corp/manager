FROM node:22-alpine AS build
WORKDIR /app
COPY webApp/package.json webApp/package-lock.json ./
RUN npm ci
COPY webApp/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 8080