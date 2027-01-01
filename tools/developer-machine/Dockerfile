# The whole project on the machine of a developer, for compose.yaml. Never for a server: it
# holds the tools, and the development server of the website.
#
# The digest gives the same image to everybody: node:24-alpine, with Node.js 24.22.1. To move
# to a newer one: docker buildx imagetools inspect node:24-alpine
FROM node:24-alpine@sha256:6a1c190e17215d844926b0677f4bf87273ff7d5e54db06d3b5b5863ab0b09a3d AS base
RUN mkdir /app && chown node:node /app
WORKDIR /app
USER node

# Only what npm ci reads. As long as it does not change, the packages come from the cache.
FROM base AS manifests
COPY --chown=node:node . .
RUN find . -type f ! -name package.json ! -name package-lock.json ! -name prisma.config.ts \
      ! -name schema.prisma -delete && find . -type d -empty -delete

FROM base
COPY --from=manifests --chown=node:node /app ./
RUN npm ci --no-audit --no-fund
COPY --chown=node:node . .
RUN npm run build
