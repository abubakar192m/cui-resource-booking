import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { app, db, resetDatabase, teardown } from './helpers.js';

const gql = (query, variables) => request(app).post('/graphql').send({ query, variables });

describe('POST /graphql (read-only equipment)', () => {
  beforeAll(resetDatabase);
  afterAll(teardown);

  it('lists equipment with paging and search, same data as the REST list', async () => {
    const res = await gql(
      `query ($q: String) { equipmentList(q: $q, limit: 5) { items { id name availableQuantity totalQuantity available } pageInfo { page limit total totalPages } } }`,
      { q: 'camera' },
    ).expect(200);
    expect(res.body.errors).toBeUndefined();
    const { items, pageInfo } = res.body.data.equipmentList;
    expect(items.map((i) => i.name)).toContain('Thermal Camera');
    const camera = items.find((i) => i.name === 'Thermal Camera');
    expect(camera).toMatchObject({ availableQuantity: 0, totalQuantity: 1, available: false });
    expect(pageInfo).toMatchObject({ page: 1, limit: 5, total: items.length });

    const rest = await request(app).get('/api/v1/resources?q=camera&limit=5').expect(200);
    expect(rest.body.data.map((i) => i.id)).toEqual(items.map((i) => i.id));
  });

  it('caps limit at 50 and rejects a page below 1', async () => {
    const capped = await gql('{ equipmentList(limit: 500) { pageInfo { limit total } } }').expect(200);
    expect(capped.body.data.equipmentList.pageInfo).toMatchObject({ limit: 50, total: 27 });
    const bad = await gql('{ equipmentList(page: 0) { pageInfo { page } } }');
    expect(bad.body.errors[0]).toMatchObject({ message: 'page must be 1 or more', extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('one item by id; an unknown or malformed id is null, not an error', async () => {
    const drone = await db.equipment({ name: 'Quadcopter Drone Kit' });
    const q = 'query ($id: ID!) { equipment(id: $id) { name availableQuantity } }';
    expect((await gql(q, { id: drone.id })).body.data.equipment).toEqual({ name: 'Quadcopter Drone Kit', availableQuantity: 1 });
    expect((await gql(q, { id: '000000000000000000000000' })).body.data.equipment).toBeNull();
    expect((await gql(q, { id: 'not-an-id' })).body.data.equipment).toBeNull();
  });

  it('categories, and there are no mutations', async () => {
    const res = await gql('{ categories }').expect(200);
    expect(res.body.data.categories).toEqual(expect.arrayContaining(['Measurement', 'Robotics']));
    const schema = await gql('{ __schema { mutationType { name } } }');
    expect(schema.body.data.__schema.mutationType).toBeNull();
    const mutation = await gql('mutation { deleteEquipment(id: "x") }');
    expect(mutation.body.errors).toBeDefined();
  });

  it('refuses a GET without a preflight header (Apollo CSRF protection)', async () => {
    const res = await request(app).get('/graphql?query=%7Bcategories%7D');
    expect(res.status).toBe(400);
  });
});
