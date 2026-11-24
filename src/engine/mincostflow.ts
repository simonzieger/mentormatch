/**
 * Min-cost max-flow (successive shortest paths with Dijkstra and potentials).
 *
 * The result is a MAXIMUM flow first, and among all maximum flows the one
 * with the lowest cost. For matching this means: as many mentees as possible
 * get a mentor; only then the quality of the pairs counts.
 *
 * All initial edge costs must be >= 0 (the caller shifts them).
 */
export class MinCostFlow {
  private to: number[] = [];
  private cap: number[] = [];
  private cost: number[] = [];
  private head: number[];
  private next: number[] = [];

  constructor(private readonly n: number) {
    this.head = new Array(n).fill(-1);
  }

  /** Adds an edge and returns its index (use it with flowOn). */
  addEdge(from: number, to: number, capacity: number, cost: number): number {
    if (cost < 0) throw new Error("MinCostFlow: initial costs must be >= 0");
    const id = this.to.length;
    this.push(from, to, capacity, cost);
    this.push(to, from, 0, -cost);
    return id;
  }

  private push(from: number, to: number, capacity: number, cost: number) {
    this.to.push(to);
    this.cap.push(capacity);
    this.cost.push(cost);
    this.next.push(this.head[from]);
    this.head[from] = this.to.length - 1;
  }

  /** Flow on the edge with the given index. */
  flowOn(edge: number): number {
    return this.cap[edge ^ 1];
  }

  run(source: number, sink: number): { flow: number; cost: number } {
    const n = this.n;
    const potential = new Array(n).fill(0);
    let flow = 0;
    let totalCost = 0;

    for (;;) {
      const dist = new Array(n).fill(Infinity);
      const prevEdge = new Array(n).fill(-1);
      dist[source] = 0;
      const heap = new MinHeap();
      heap.push(0, source);
      while (heap.size) {
        const [d, u] = heap.pop();
        if (d > dist[u]) continue;
        for (let e = this.head[u]; e !== -1; e = this.next[e]) {
          if (this.cap[e] <= 0) continue;
          const v = this.to[e];
          const nd = d + this.cost[e] + potential[u] - potential[v];
          if (nd < dist[v]) {
            dist[v] = nd;
            prevEdge[v] = e;
            heap.push(nd, v);
          }
        }
      }
      if (dist[sink] === Infinity) break;
      for (let v = 0; v < n; v++) if (dist[v] < Infinity) potential[v] += dist[v];

      // bottleneck
      let push = Infinity;
      for (let v = sink; v !== source; v = this.to[prevEdge[v] ^ 1]) push = Math.min(push, this.cap[prevEdge[v]]);
      for (let v = sink; v !== source; v = this.to[prevEdge[v] ^ 1]) {
        const e = prevEdge[v];
        this.cap[e] -= push;
        this.cap[e ^ 1] += push;
        totalCost += push * this.cost[e];
      }
      flow += push;
    }
    return { flow, cost: totalCost };
  }
}

class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size() {
    return this.keys.length;
  }
  push(k: number, v: number) {
    const keys = this.keys, vals = this.vals;
    let i = keys.length;
    keys.push(k);
    vals.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= k) break;
      keys[i] = keys[p];
      vals[i] = vals[p];
      i = p;
    }
    keys[i] = k;
    vals[i] = v;
  }
  pop(): [number, number] {
    const keys = this.keys, vals = this.vals;
    const top: [number, number] = [keys[0], vals[0]];
    const k = keys.pop()!;
    const v = vals.pop()!;
    if (keys.length) {
      let i = 0;
      const n = keys.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= k) break;
        keys[i] = keys[c];
        vals[i] = vals[c];
        i = c;
      }
      keys[i] = k;
      vals[i] = v;
    }
    return top;
  }
}
