FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
COPY shared/package.json ./shared/
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm install --workspace=shared --workspace=frontend

COPY shared ./shared
COPY frontend ./frontend

RUN npm run build --workspace=shared

EXPOSE 5173

CMD ["npm", "run", "dev", "--workspace=frontend"]
