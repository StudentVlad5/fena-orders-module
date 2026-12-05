FROM node:22-alpine

WORKDIR /app

# OpenSSL потрібен для Prisma на Alpine Linux
RUN apk add --no-cache openssl

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci
RUN npx prisma generate

COPY . .
RUN npm run build

EXPOSE 4000

CMD ["npm", "run", "start:api"]