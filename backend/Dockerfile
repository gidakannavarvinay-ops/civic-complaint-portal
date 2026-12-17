FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
COPY shared/package.json ./shared/
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm install --workspace=shared --workspace=backend

COPY shared ./shared
COPY backend ./backend

RUN npm run build --workspace=shared

EXPOSE 5000

CMD ["npm", "run", "dev", "--workspace=backend"]
