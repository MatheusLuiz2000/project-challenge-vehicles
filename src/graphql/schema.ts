export const typeDefs = `
  type VehicleType {
    typeId: Int!
    typeName: String!
  }

  type Make {
    makeId: Int!
    makeName: String!
    vehicleTypes: [VehicleType!]!
  }

  type PageInfo {
    total: Int!
    limit: Int!
    offset: Int!
    hasNextPage: Boolean!
  }

  type MakeConnection {
    items: [Make!]!
    pageInfo: PageInfo!
  }

  enum IngestionStatus {
    running
    success
    partial
    failed
  }

  type IngestionRun {
    id: ID!
    status: IngestionStatus!
    startedAt: String!
    finishedAt: String
    makesIngested: Int!
    typesIngested: Int!
    failedMakeIds: [Int!]!
    errorMessage: String
  }

  type Stats {
    totalMakes: Int!
    latestRun: IngestionRun
  }

  type Query {
    makes(search: String, vehicleTypeId: Int, limit: Int = 25, offset: Int = 0): MakeConnection!
    make(makeId: Int!): Make
    vehicleTypes: [VehicleType!]!
    stats: Stats!
  }
`;
