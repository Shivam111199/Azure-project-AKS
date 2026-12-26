FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server.js index.html styles.css app.js ./
USER node

EXPOSE 3000
CMD ["node", "server.js"]
