# The model and the cache stay outside, in ai/model and ai/cache, so they work on both ARM and AMD.
FROM node:24-slim
WORKDIR /app
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip ONNXRUNTIME_NODE_INSTALL=skip
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && rm -rf node_modules/onnxruntime-node/bin/napi-v*/win32 node_modules/onnxruntime-node/bin/napi-v*/darwin && npm cache clean --force
COPY server.js ./
USER node
CMD ["node", "server.js"]
