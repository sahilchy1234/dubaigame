FROM node:20-slim

WORKDIR /app

COPY package.json ./
COPY server/package*.json ./server/
COPY client/package*.json ./client/

RUN npm --prefix server install --omit=dev && npm --prefix client install --legacy-peer-deps

COPY . .

RUN npm --prefix client run build

EXPOSE 4000
CMD ["node", "server/index.js"]
