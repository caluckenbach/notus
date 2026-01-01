FROM oven/bun:1 AS base
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    ffmpeg \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install opencode
RUN curl -fsSL https://opencode.ai/install.sh | bash \
    && mv ~/.local/bin/opencode /usr/local/bin/opencode

# Install dependencies
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# Copy source
COPY src ./src
COPY tsconfig.json biome.json ./

# Create data directory
RUN mkdir -p /data/backups /data/jobs

# Run the bot
CMD ["bun", "run", "src/index.ts"]
