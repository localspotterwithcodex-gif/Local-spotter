import { walkingPath } from './walking-path';

describe('walkingPath', () => {
  const stops = [
    { lat: 52.3801, lng: 4.6368 },
    { lat: 52.3812, lng: 4.6345 },
    { lat: 52.3797, lng: 4.6321 },
  ];
  const orsBody = {
    features: [
      {
        geometry: { coordinates: [[4.6368, 52.3801], [4.6355, 52.3806], [4.6345, 52.3812], [4.6321, 52.3797]] },
        properties: { summary: { distance: 812.4, duration: 584.9 } },
      },
    ],
  };
  const ok = (body: unknown) => jest.fn(async () => ({ ok: true, json: async () => body })) as unknown as typeof fetch;

  it('joins the stops with straight lines when no key is configured, without calling the provider', async () => {
    const fetchImpl = ok(orsBody);
    expect(await walkingPath(stops, undefined, fetchImpl)).toEqual({ source: 'straight', points: stops, distanceKm: null, durationMinutes: null });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns the OpenRouteService walking line as lat/lng with distance and time', async () => {
    const fetchImpl = ok(orsBody);
    const path = await walkingPath(stops, 'ors-key', fetchImpl, 1);
    expect(path).toMatchObject({ source: 'openrouteservice', distanceKm: 0.81, durationMinutes: 10 });
    expect(path.points[1]).toEqual({ lat: 52.3806, lng: 4.6355 });
    const [url, init] = (fetchImpl as jest.Mock).mock.calls[0];
    expect(url).toContain('/foot-walking/');
    expect(init.headers.Authorization).toBe('ors-key');
    expect(JSON.parse(init.body).coordinates[0]).toEqual([4.6368, 52.3801]); // ORS wants [lng, lat]
  });

  it('asks the provider once per set of stops within a day', async () => {
    const other = [stops[0], { lat: 52.09, lng: 5.12 }];
    const fetchImpl = ok(orsBody);
    await walkingPath(other, 'ors-key', fetchImpl, 1000);
    await walkingPath(other, 'ors-key', fetchImpl, 2000);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('falls back to straight lines when the provider refuses, fails or answers nonsense', async () => {
    const refused = jest.fn(async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;
    const broken = jest.fn(async () => { throw new Error('timeout'); }) as unknown as typeof fetch;
    const nonsense = ok({ features: [{ geometry: { coordinates: 'x' } }] });
    for (const f of [refused, broken, nonsense]) {
      expect((await walkingPath([{ lat: 1, lng: 1 }, { lat: 2, lng: 2 }], 'k', f, 5)).source).toBe('straight');
    }
  });
});
