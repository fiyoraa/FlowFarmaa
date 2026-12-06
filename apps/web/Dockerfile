FROM node:22-alpine
WORKDIR /app

ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=$VITE_API_URL

COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/

RUN npm ci --workspace=@flowfarmaa/web --include-workspace-root

COPY apps/web ./apps/web
RUN npm run build --workspace=@flowfarmaa/web

EXPOSE 5173
CMD ["npm", "run", "preview", "--workspace=@flowfarmaa/web", "--", "--host", "0.0.0.0", "--port", "5173"]
