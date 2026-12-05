# laplap-web image (INF-06, INF-10). `dist/` is built on an x86 runner; this file only copies files
# onto an arm64 nginx base, so the arm64 build needs no emulation (no RUN steps).
FROM nginxinc/nginx-unprivileged:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/

EXPOSE 8080
