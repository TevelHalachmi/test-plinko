# Build context must be the games/ parent directory so we can access shared/
FROM nginx:alpine

# Copy game files from plinko/
COPY plinko/index.html /usr/share/nginx/html/
COPY plinko/css/ /usr/share/nginx/html/css/
COPY plinko/js/ /usr/share/nginx/html/js/
COPY plinko/img/ /usr/share/nginx/html/img/
COPY plinko/audio/ /usr/share/nginx/html/audio/
COPY plinko/lang/ /usr/share/nginx/html/lang/

# Copy shared GDK client
COPY shared/gdk-client.js /usr/share/nginx/html/shared/gdk-client.js

# Custom nginx config
COPY plinko/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO /dev/null http://localhost/ || exit 1
