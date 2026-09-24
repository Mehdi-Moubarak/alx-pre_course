# Contexte de build : racine du dépôt (pour inclure shared/)
FROM node:22-alpine
WORKDIR /app/simulator
COPY simulator/ ./
COPY shared/ /app/shared/
ENV SHARED_DIR=/app/shared
CMD ["node", "src/index.js"]
