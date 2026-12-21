// Compare the exact bytes loaded by this tab, including a missing initial log.
// Web Locks serialize cooperating tabs across the read/compare/write boundary.
export async function saveLog({ storage, locks, key, expected, next }) {
  const write = () => {
    if (storage.getItem(key) !== expected) return false;
    storage.setItem(key, next);
    return true;
  };
  return locks ? locks.request(key, write) : write();
}
