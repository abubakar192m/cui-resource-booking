// Read-only GraphQL endpoint for the equipment catalogue (Apollo Server), at POST /graphql.
// It reuses the same service (and Redis cache) as GET /api/v1/resources and has no mutations.
import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled';
import { expressMiddleware } from '@as-integrations/express5';
import { GraphQLError } from 'graphql';
import * as equipment from '../modules/equipment/equipment.service.js';
import { ApiError } from '../utils/ApiError.js';

export const MAX_LIMIT = 50;

export const typeDefs = /* GraphQL */ `
  "A piece of lab equipment. availableQuantity is the live number of units not on loan."
  type Equipment {
    id: ID!
    name: String!
    category: String!
    description: String
    location: String
    totalQuantity: Int!
    availableQuantity: Int!
    available: Boolean!
  }

  type PageInfo {
    page: Int!
    limit: Int!
    total: Int!
    totalPages: Int!
  }

  type EquipmentPage {
    items: [Equipment!]!
    pageInfo: PageInfo!
  }

  type Query {
    "One active item, or null if there is no such item."
    equipment(id: ID!): Equipment
    "Active items, sorted by name. q searches name, description and category; limit is at most 50."
    equipmentList(q: String, category: String, page: Int = 1, limit: Int = 12): EquipmentPage!
    "Every category that has at least one active item."
    categories: [String!]!
  }
`;

const badInput = (message) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

export const resolvers = {
  Equipment: {
    available: (item) => item.availableQuantity > 0,
  },
  Query: {
    async equipment(_parent, { id }) {
      try {
        return (await equipment.getEquipment(id, { canSeeInactive: false })).item;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
    async equipmentList(_parent, { q, category, page, limit }) {
      if (!Number.isInteger(page) || page < 1) throw badInput('page must be 1 or more');
      if (!Number.isInteger(limit) || limit < 1) throw badInput('limit must be 1 or more');
      if ((q ?? '').length > 100) throw badInput('q can be at most 100 characters');
      const pageSize = Math.min(limit, MAX_LIMIT);
      const { items, meta } = await equipment.listEquipment(
        { search: q?.trim() || undefined, category: category?.trim() || undefined, page, pageSize, sort: 'name' },
        { canSeeInactive: false },
      );
      return { items, pageInfo: { page, limit: pageSize, total: meta.total, totalPages: meta.totalPages } };
    },
    async categories() {
      return (await equipment.getCategories()).categories;
    },
  },
};

// Apollo must start before it can serve; requests that arrive earlier wait for it.
export function graphqlMiddleware() {
  const server = new ApolloServer({
    typeDefs,
    resolvers,
    introspection: true,
    plugins: [ApolloServerPluginLandingPageDisabled()],
  });
  const ready = server.start().then(() => expressMiddleware(server));
  return (req, res, next) => ready.then((handle) => handle(req, res, next), next);
}
