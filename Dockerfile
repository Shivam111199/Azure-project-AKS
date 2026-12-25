FROM nginx:stable-alpine

# Remove the default Nginx landing page and add our static website.
RUN rm -rf /usr/share/nginx/html/*
COPY index.html styles.css app.js /usr/share/nginx/html/

EXPOSE 80

# Keep Nginx in the foreground so the container stays alive.
CMD ["nginx", "-g", "daemon off;"]
