import Redis, { Cluster } from 'ioredis';

import { AppConfigService } from '../../src/config/app-config.service';
import type { Env } from '../../src/config/env.schema';
import { RedisService } from '../../src/infra/cache/redis.service';

jest.mock('ioredis', () => {
  const client = jest.fn();
  const cluster = jest.fn();
  Object.defineProperty(client, 'Cluster', { value: cluster, writable: true });
  return { __esModule: true, default: client, Redis: client, Cluster: cluster };
});

const RedisMock = Redis as unknown as jest.Mock;
const ClusterMock = Cluster as unknown as jest.Mock;

interface FakeClient {
  on: jest.Mock;
  connect: jest.Mock;
  quit: jest.Mock;
  disconnect: jest.Mock;
  get: jest.Mock;
  set: jest.Mock;
  del: jest.Mock;
  eval: jest.Mock;
  ping: jest.Mock;
  scan: jest.Mock;
  nodes: jest.Mock;
}

function fakeClient(): FakeClient {
  return {
    on: jest.fn(),
    connect: jest.fn().mockResolvedValue(undefined),
    quit: jest.fn().mockResolvedValue('OK'),
    disconnect: jest.fn(),
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue('OK'),
    del: jest.fn().mockResolvedValue(1),
    eval: jest.fn().mockResolvedValue(1),
    ping: jest.fn().mockResolvedValue('PONG'),
    scan: jest.fn().mockResolvedValue(['0', []]),
    nodes: jest.fn().mockReturnValue([]),
  };
}

function config(clusterNodes: string[] = []): AppConfigService {
  return new AppConfigService({
    REDIS_URL: 'redis://localhost:6379',
    REDIS_CLUSTER_NODES: clusterNodes,
    REDIS_KEY_PREFIX: 'test:',
  } as unknown as Env);
}

let standalone: FakeClient;
let clustered: FakeClient;

beforeEach(() => {
  jest.clearAllMocks();
  standalone = fakeClient();
  clustered = fakeClient();
  RedisMock.mockImplementation(() => standalone);
  ClusterMock.mockImplementation(() => clustered);
});

describe('RedisService topology', () => {
  it('uses a standalone client when no cluster nodes are configured', () => {
    const service = new RedisService(config());

    expect(RedisMock).toHaveBeenCalledTimes(1);
    expect(ClusterMock).not.toHaveBeenCalled();
    expect(service.isCluster).toBe(false);

    const options = RedisMock.mock.calls[0][1] as Record<string, unknown>;
    expect(options).toMatchObject({ lazyConnect: true, enableOfflineQueue: false });
  });

  it('uses a cluster client with master reads and parsed seed nodes', () => {
    const service = new RedisService(config(['redis-1:6379', 'redis://redis-2:6380']));

    expect(RedisMock).not.toHaveBeenCalled();
    expect(ClusterMock).toHaveBeenCalledTimes(1);
    expect(service.isCluster).toBe(true);

    const [nodes, options] = ClusterMock.mock.calls[0] as [
      Array<{ host: string; port: number }>,
      Record<string, unknown>,
    ];
    expect(nodes).toEqual([
      { host: 'redis-1', port: 6379 },
      { host: 'redis-2', port: 6380 },
    ]);
    expect(options).toMatchObject({
      lazyConnect: true,
      enableOfflineQueue: false,
      scaleReads: 'master',
    });
  });

  it('rejects a malformed seed instead of failing on the first request', () => {
    expect(() => new RedisService(config(['not a node']))).toThrow(
      /Invalid REDIS_CLUSTER_NODES entry/,
    );
  });
});

describe('RedisService cluster-aware helpers', () => {
  it('SCANs a standalone client directly', async () => {
    standalone.scan.mockResolvedValueOnce(['0', ['test:a', 'test:b']]);
    const service = new RedisService(config());

    await expect(service.scanKeys('test:*')).resolves.toEqual(['test:a', 'test:b']);
    expect(standalone.scan).toHaveBeenCalledWith('0', 'MATCH', 'test:*', 'COUNT', 200);
  });

  it('SCANs every master and de-duplicates in cluster mode', async () => {
    const first = fakeClient();
    const second = fakeClient();
    first.scan.mockResolvedValueOnce(['0', ['test:a']]);
    second.scan.mockResolvedValueOnce(['0', ['test:a', 'test:b']]);
    clustered.nodes.mockReturnValue([first, second]);
    const service = new RedisService(config(['redis-1:6379']));

    await expect(service.scanKeys('test:*')).resolves.toEqual(['test:a', 'test:b']);
    expect(clustered.nodes).toHaveBeenCalledWith('master');
  });

  it('deletes cluster keys one at a time to avoid CROSSSLOT', async () => {
    const service = new RedisService(config(['redis-1:6379']));

    await expect(service.deleteKeys(['test:a', 'test:b'])).resolves.toBe(2);
    expect(clustered.del).toHaveBeenCalledTimes(2);
    expect(clustered.del).toHaveBeenNthCalledWith(1, 'test:a');
    expect(clustered.del).toHaveBeenNthCalledWith(2, 'test:b');
  });

  it('deletes standalone keys in one command', async () => {
    standalone.del.mockResolvedValue(2);
    const service = new RedisService(config());

    await expect(service.deleteKeys(['test:a', 'test:b'])).resolves.toBe(2);
    expect(standalone.del).toHaveBeenCalledWith('test:a', 'test:b');
  });

  it('refuses a multi-key Lua script in cluster mode', async () => {
    const service = new RedisService(config(['redis-1:6379']));

    await expect(service.evalScript('return 1', ['a', 'b'], [])).rejects.toThrow(
      /exactly one key/,
    );
    expect(clustered.eval).not.toHaveBeenCalled();
  });

  it('passes a single-key Lua script through unchanged', async () => {
    const service = new RedisService(config(['redis-1:6379']));

    await service.evalScript('return 1', ['test:key'], [1, 'x']);
    expect(clustered.eval).toHaveBeenCalledWith('return 1', 1, 'test:key', '1', 'x');
  });
});
