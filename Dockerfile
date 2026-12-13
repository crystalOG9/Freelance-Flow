FROM node:22-slim

WORKDIR /app

COPY package.json ./
COPY server/package.json server/package-lock.json ./server/
COPY client/package.json client/package-lock.json ./client/

RUN npm --prefix server ci --omit=dev && npm --prefix client ci

COPY server ./server
COPY client ./client

RUN npm --prefix client run build

ENV NODE_ENV=production \
    PORT=5000 \
    SEED_EVALUATOR_ACCOUNTS=true \
    ALLOW_DEMO_PLAN_SWITCH=true \
    ALLOW_WORKSPACE_AUTO_LOGIN=true

EXPOSE 5000

CMD ["npm", "start"]
