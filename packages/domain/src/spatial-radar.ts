export interface VisitSample {
  ratio: number;
  observedAt: string;
}

export interface AccelerationSummary {
  latestRatio: number;
  previousRatio: number;
  delta: number;
  accelerating: boolean;
}

export interface NeighborPair {
  parcelA: string;
  parcelB: string;
  distanceMeters: number;
}

export interface SpatialCluster {
  parcelIds: string[];
  minDistanceMeters: number;
}

const ACCELERATION_THRESHOLD = 0.05;

export function computeAcceleration(
  orderedMeasuredVisits: VisitSample[],
): AccelerationSummary | null {
  if (orderedMeasuredVisits.length < 2) return null;
  const latest = orderedMeasuredVisits[0]!;
  const previous = orderedMeasuredVisits[1]!;
  const delta = Number((latest.ratio - previous.ratio).toFixed(4));
  return {
    latestRatio: latest.ratio,
    previousRatio: previous.ratio,
    delta,
    accelerating: delta >= ACCELERATION_THRESHOLD,
  };
}

export function groupSpatialClusters(pairs: NeighborPair[]): SpatialCluster[] {
  const adjacency = new Map<string, { neighbor: string; distance: number }[]>();
  for (const pair of pairs) {
    if (!adjacency.has(pair.parcelA)) adjacency.set(pair.parcelA, []);
    if (!adjacency.has(pair.parcelB)) adjacency.set(pair.parcelB, []);
    adjacency
      .get(pair.parcelA)!
      .push({ neighbor: pair.parcelB, distance: pair.distanceMeters });
    adjacency
      .get(pair.parcelB)!
      .push({ neighbor: pair.parcelA, distance: pair.distanceMeters });
  }

  const visited = new Set<string>();
  const clusters: SpatialCluster[] = [];

  for (const node of adjacency.keys()) {
    if (visited.has(node)) continue;
    const queue = [node];
    visited.add(node);
    const members: string[] = [];
    let minDistance = Number.POSITIVE_INFINITY;

    while (queue.length > 0) {
      const current = queue.shift()!;
      members.push(current);
      for (const edge of adjacency.get(current) ?? []) {
        if (edge.distance < minDistance) minDistance = edge.distance;
        if (!visited.has(edge.neighbor)) {
          visited.add(edge.neighbor);
          queue.push(edge.neighbor);
        }
      }
    }

    if (members.length >= 2) {
      clusters.push({
        parcelIds: members,
        minDistanceMeters: Math.round(minDistance),
      });
    }
  }

  return clusters.sort((a, b) => b.parcelIds.length - a.parcelIds.length);
}
