FROM oven/bun:1.4.2

WORKDIR /app


COPY package.json .

COPY shared/monitoring/package.json ./shared/monitoring/
COPY shared/errors/package.json ./shared/errors/
COPY shared/inbox-consumer/package.json ./shared/inbox-consumer/
COPY shared/outbox-publisher/package.json ./shared/outbox-publisher/
COPY shared/rabbitmq/package.json ./shared/rabbitmq/

COPY services/validators-pool/package.json ./services/validators-pool/

COPY bun.lockb .


RUN bun install


COPY shared/ ./shared/


COPY services/validators-pool ./services/validators-pool


EXPOSE ${PORT}


WORKDIR /app/services/validators-pool
ENTRYPOINT ["bun"]
CMD ["src/index.ts"]
