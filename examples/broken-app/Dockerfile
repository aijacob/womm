FROM node:22
WORKDIR /app
COPY . .
RUN source ./scripts/env.sh && npm ci
CMD ["node", "src/index.js"]
