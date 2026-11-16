# ---- 前端构建阶段 ----
FROM node:18-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- Nginx 运行阶段 ----
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html

# SPA 路由回退
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
