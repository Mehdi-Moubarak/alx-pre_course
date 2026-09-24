import { readFileSync } from 'node:fs';
import { distanceKm, pick } from './geo.js';

/** Graphe routier simplifié de Casablanca (partagé avec l'API). */
export class RoadNetwork {
  constructor(file) {
    const json = JSON.parse(readFileSync(file, 'utf8'));
    this.nodes = json.nodes;
    this.adj = {};
    for (const [a, b] of json.edges) {
      const d = distanceKm(this.point(a), this.point(b));
      (this.adj[a] ??= {})[b] = d;
      (this.adj[b] ??= {})[a] = d;
    }
  }

  point(id) {
    return [this.nodes[id].lat, this.nodes[id].lng];
  }

  name(id) {
    return this.nodes[id].name;
  }

  randomNode(except) {
    return pick(Object.keys(this.nodes).filter((n) => n !== except));
  }

  /** Nœud aléatoire dont le trajet depuis `from` fait au moins `minKm`. */
  randomDestination(from, minKm = 0) {
    for (let i = 0; i < 20; i++) {
      const to = this.randomNode(from);
      const path = this.route(from, to);
      if (path.km >= minKm) return { to, ...path };
    }
    const to = this.randomNode(from);
    return { to, ...this.route(from, to) };
  }

  /** Dijkstra : renvoie la polyligne [[lat, lng], ...] et sa longueur. */
  route(from, to) {
    const dist = { [from]: 0 };
    const prev = {};
    const queue = new Set(Object.keys(this.nodes));
    while (queue.size) {
      let u = null;
      for (const n of queue) if (dist[n] !== undefined && (u === null || dist[n] < dist[u])) u = n;
      if (u === null || u === to) break;
      queue.delete(u);
      for (const [v, w] of Object.entries(this.adj[u] ?? {})) {
        if (queue.has(v) && (dist[v] === undefined || dist[u] + w < dist[v])) {
          dist[v] = dist[u] + w;
          prev[v] = u;
        }
      }
    }
    const ids = [to];
    while (ids[0] !== from) ids.unshift(prev[ids[0]]);
    return { points: ids.map((id) => this.point(id)), km: dist[to] };
  }
}
