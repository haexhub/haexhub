# Build stage: the static files of the single-page app.
FROM node:22-alpine AS build
WORKDIR /app

# pnpm in the version package.json pins via `packageManager`
RUN corepack enable

COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm generate
# The hashes of the page's inline scripts, for the content-security policy (see docker/entrypoint.sh).
RUN node docker/csp-script-hashes.mjs .output/public/index.html /app/script-src-hashes

# Runtime stage: static files behind nginx, without root and without any secret.
FROM nginxinc/nginx-unprivileged:1.31.7-alpine3.24

COPY --from=build /app/.output/public /usr/share/nginx/html
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY docker/entrypoint.sh /haexhub-entrypoint.sh
COPY --from=build /app/script-src-hashes /etc/haexhub/script-src-hashes

# The entrypoint writes config.json at start, as the non-root user of this image.
USER root
RUN chown nginx:nginx /usr/share/nginx/html/config.json && chmod +x /haexhub-entrypoint.sh
USER nginx

EXPOSE 8080
ENTRYPOINT ["/haexhub-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
