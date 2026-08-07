# vPIC GraphQL Service

This service offers a single GraphQL endpoint that gathers vehicle data from the NHTSA vPIC API (XML), adds it to a PostgreSQL database and retrieves it.

It is developed using TypeScript, Fastify, Mercurius, Prisma, and Pino.

---

## Running it

You only need Docker.

```bash

docker compose up --build

```

This command initializes PostgreSQL, runs the migrations, and starts both the API and the automatic ingestion. Wait for `Ingestão concluída` (completed ingestion) in the logs — this will take about 15 seconds.

You can access the API at **http://localhost:3005/graphiql** and try the following request:

```graphql
{
  makes(limit: 5) {
    items {
      makeId

      makeName

      vehicleTypes {
        typeId
        typeName
      }
    }

    pageInfo {
      total
      limit
      offset
      hasNextPage
    }
  }
}
```

You can also try the following requests:

```graphql
{
  make(makeId: 608) {
    makeName
    vehicleTypes {
      typeName
    }
  }
}

{
  makes(search: "trailer", limit: 3) {
    items {
      makeName
    }
  }
}

{
  vehicleTypes {
    typeId
    typeName
  }
}

{
  stats {
    totalMakes
    latestRun {
      status
      makesIngested
      typesIngested
    }
  }
}
```

To check the service status run the following command:

```bash

curl http://localhost:3005/health

```

To stop the service run the command:

```bash

docker compose down -v

```

** Heads up:** by default only the first 100 makes are ingested for a quicker demo. This means that by using `make(makeId: 440)` will return `NOT_FOUND` since it is not one of the first 100 makes. In order to get the complete list of makes (around ~12,300 makes), in `docker-compose.yml` set `INGEST_MAKE_LIMIT: 0`.

---

## Running the tests

You can run the tests using the following commands:

```bash

pnpm install

pnpm test:unit # doesn't need a database

pnpm test # needs a running PostgreSQL

```

---

## Local development

```bash
docker compose up -d postgres
cp .env.example .env
pnpm install
pnpm migrate
pnpm ingest
pnpm dev
```

All configuration lives in environment variables, documented in `.env.example` and
validated on startup.

---

## Project structure

```
src/
├── domain/          business logic — transformation, error types
├── infra/vpic/      NHTSA client and XML parsing
├── repositories/    persistence (Prisma)
├── services/        orchestration
├── graphql/         schema and resolvers
└── config/          environment configuration
```

---

## A note

Thank you for the challenge — it was genuinely a fun one to build, and a good excuse to
put together something end to end rather than a toy.

I'd also like to apologise for the delay in delivering it. I ran into a personal matter
that took priority for a while. I appreciate your patience, and I hope the result was
worth the wait.
