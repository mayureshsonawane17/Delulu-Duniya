import * as THREE from 'three';

export const DISTRICT_DEFS = {
  downtown: {
    name: 'Downtown Commercial',
    center: { x: 0, z: 0 },
    bounds: { minX: -70, maxX: 70, minZ: -70, maxZ: 70 },
    color: '#00d2ff',
    description: 'Corporate skyscrapers, luxury shopping, and the iconic Central Plaza.',
  },
  entertainment: {
    name: 'Neon Entertainment',
    center: { x: -130, z: -130 },
    bounds: { minX: -200, maxX: -70, minZ: -200, maxZ: -70 },
    color: '#ff007f',
    description: 'Arcade arena, race hub, street football court, and glowing neon clubs.',
  },
  residential: {
    name: 'Oakwood Residential',
    center: { x: 130, z: -130 },
    bounds: { minX: 70, maxX: 200, minZ: -200, maxZ: -70 },
    color: '#ffaa00',
    description: 'Modern mid-rise apartments, peaceful townhouses, and neighborhood parks.',
  },
  industrial: {
    name: 'Bayview Industrial',
    center: { x: -130, z: 130 },
    bounds: { minX: -200, maxX: -70, minZ: 70, maxZ: 200 },
    color: '#ffdd00',
    description: 'Shipping warehouses, cargo container terminals, and vehicle test yards.',
  },
  park: {
    name: 'Emerald Lakeside Park',
    center: { x: 130, z: 130 },
    bounds: { minX: 70, maxX: 200, minZ: 70, maxZ: 200 },
    color: '#00e676',
    description: 'Lakeside walking paths, fishing pier, parkour obstacle course, and dense greenery.',
  },
};

export function getDistrictAt(x, z) {
  for (const [key, d] of Object.entries(DISTRICT_DEFS)) {
    if (x >= d.bounds.minX && x <= d.bounds.maxX && z >= d.bounds.minZ && z <= d.bounds.maxZ) {
      return { id: key, ...d };
    }
  }
  return { id: 'downtown', ...DISTRICT_DEFS.downtown };
}
