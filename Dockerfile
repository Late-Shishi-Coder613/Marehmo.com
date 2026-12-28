FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
COPY admin ./admin
COPY cli/marehmocom.py ./cli/
USER node
ENV HOST=0.0.0.0 PORT=4613 PUBLIC_PORT=4614 DATA_DIR=/app/data DIST_DIR=/app/data/dist
EXPOSE 4613 4614
CMD ["node", "src/server.js"]
