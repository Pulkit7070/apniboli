FROM node:24-bookworm-slim
WORKDIR /app
COPY . .
RUN npm ci && node apps/web/scripts/copy-vad-assets.mjs && npm run build
ENV NODE_ENV=production
EXPOSE 8787
CMD ["npm", "start", "-w", "@apniboli/server"]
