// Legacy stub kept only for type compatibility with archived Zite endpoint files.
// Runtime data access now goes exclusively through Express + Turso (/api/rpc/*).
export const zite: any = new Proxy(
  {},
  {
    get() {
      throw new Error('Direct client database access is disabled. Use the server API.');
    },
  }
);
