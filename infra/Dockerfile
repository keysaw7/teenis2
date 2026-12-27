FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=2567
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/client/package.json apps/client/
RUN npm ci --omit=dev -w @teenis2/server -w @teenis2/shared && npm cache clean --force
COPY packages/shared packages/shared
COPY apps/server apps/server
USER node
WORKDIR /app/apps/server
CMD ["node", "--import", "tsx", "src/index.ts"]
