FROM node:26-alpine AS build
WORKDIR /source
COPY package.json package-lock.json ./
RUN npm ci
COPY . ./
RUN npm run build

FROM nginx:1.30-alpine AS web
# The example site of the image.
RUN rm /etc/nginx/conf.d/default.conf /usr/share/nginx/html/*
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/app.conf.template /etc/nginx/templates/
COPY --chmod=755 nginx/10-check-api-url.sh /docker-entrypoint.d/
COPY --from=build /source/dist /usr/share/nginx/html
# The first two are settings of the entrypoint of the image: the folder for the result of the
# template, and to read the DNS servers from /etc/resolv.conf.
ENV NGINX_ENVSUBST_OUTPUT_DIR=/tmp \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER="^(API_URL|NGINX_LOCAL_RESOLVERS)$" \
    NGINX_ENTRYPOINT_QUIET_LOGS=1
EXPOSE 8080
# The user nginx, as a number so that Kubernetes can check it.
USER 101
