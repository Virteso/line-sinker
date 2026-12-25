// Worker for solve() in server.ts: tries every step-th nonce until sha256(prefix + nonce) <= target.
declare var self: Worker

self.onmessage = ({ data: { prefix, target, start, step } }) => {
  const goal = Buffer.from(target, 'hex'), hash = Buffer.alloc(32)
  for (let n = start; ; n += step) {
    Bun.SHA256.hash(prefix + n, hash)
    if (hash.compare(goal) <= 0) return postMessage(n)
  }
}
