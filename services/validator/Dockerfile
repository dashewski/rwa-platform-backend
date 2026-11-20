FROM oven/bun:1.4.2

WORKDIR /app


COPY package.json .

COPY shared/monitoring/package.json ./shared/monitoring/
COPY shared/errors/package.json ./shared/errors/
COPY shared/inbox-consumer/package.json ./shared/inbox-consumer/
COPY shared/outbox-publisher/package.json ./shared/outbox-publisher/
COPY shared/rabbitmq/package.json ./shared/rabbitmq/

COPY services/rwa/package.json ./services/rwa/
COPY services/validator/package.json ./services/validator/

COPY bun.lockb .


RUN bun install


COPY shared/ ./shared/


COPY services/validator ./services/validator


EXPOSE ${PORT}


WORKDIR /app/services/validator
ENTRYPOINT ["bun"]
CMD ["src/index.ts"]
