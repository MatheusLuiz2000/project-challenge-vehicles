import { IResolvers, MercuriusContext, MercuriusLoaders } from 'mercurius';
import '@/graphql/context';
import { ListMakesInput } from '@/services/MakeService';
import { Make, VehicleType } from '@/domain/vehicle';

export const resolvers: IResolvers = {
  Query: {
    makes: async (_parent, args: ListMakesInput, context: MercuriusContext) => {
      return await context.makeService.listMakes(args);
    },

    make: async (_parent, { makeId }: { makeId: number }, context: MercuriusContext) => {
      return await context.makeService.getMake(makeId);
    },

    vehicleTypes: async (_parent, _args, context: MercuriusContext) => {
      return await context.makeService.listVehicleTypes();
    },

    stats: async (_parent, _args, context: MercuriusContext) => {
      const { totalMakes, latestRun } = await context.makeService.getStats();

      return {
        totalMakes,
        latestRun: latestRun && {
          ...latestRun,
          startedAt: latestRun.startedAt.toISOString(),
          finishedAt: latestRun.finishedAt?.toISOString() ?? null,
        },
      };
    },
  },
};

export const loaders: MercuriusLoaders = {
  Make: {
    vehicleTypes: async (queries: { obj: Make }[], context: MercuriusContext): Promise<VehicleType[][]> => {
      const makeIds = queries.map((query) => query.obj.makeId);
      const grouped = await context.makeService.getVehicleTypesByMakeIds([...new Set(makeIds)]);

      return makeIds.map((makeId) => grouped.get(makeId) ?? []);
    },
  },
};
