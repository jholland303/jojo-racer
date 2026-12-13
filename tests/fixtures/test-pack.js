// A tiny pack for tests: one car that replaces the Padre Cart and one rider.
export const info = { name: 'Test pack', version: 1 };
export default function (api) {
  const { plastic, STYLES } = api.car;
  api.addStyle('greencart', (K, color) => STYLES.padre(K, color));
  api.addCars([{ id: 'b-testcart', replaces: 'b-padre', name: 'Green Cart', color: 0x00a843, style: 'greencart', stats: { speed: 1, turn: 1 } }]);
  api.addRiders({ tester: { name: 'Tester', blurb: 'Only in tests.', skin: '#f6c927', shirt: '#00a843', arm: '#00a843', hand: '#f6c927', leg: '#333333', face: { mouth: 'smile', brows: 'arc' } } }, 'jojo');
  void plastic;
}
