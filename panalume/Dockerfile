# The app (panalume/app in this repository) is built here, from source, and the
# result copied into the image. Home Assistant builds this add-on itself (config.yaml
# has no image: line), on the machine it runs on, so the build stage has no
# --platform=$BUILDPLATFORM: that argument only exists with BuildKit, and a local
# build's platform is the target's anyway. node:22-alpine is multi-arch, so no
# build.yaml is needed to pick a base image per architecture.
FROM node:22-alpine AS build
WORKDIR /app
COPY app/package*.json ./
RUN npm ci
COPY app/ ./
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ARG BUILD_VERSION=dev
ARG BUILD_ARCH=amd64
LABEL io.hass.type="addon" io.hass.name="Panalume" io.hass.version="$BUILD_VERSION" io.hass.arch="$BUILD_ARCH" \
  org.opencontainers.image.source="https://github.com/leacho73/panalume" org.opencontainers.image.version="$BUILD_VERSION"
WORKDIR /app
ENV NODE_ENV=production PORT=8099
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/package.json ./
CMD ["node", "server/index.js"]
