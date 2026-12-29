export interface MediaAssetRef {
  key: string;
  url: string;
  contentType: string;
  provider: 'r2' | 's3' | 'local';
}

export interface StorageAdapter {
  readonly provider: 'r2' | 's3' | 'local';
  putObject(params: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<MediaAssetRef>;
  getPublicUrl(key: string): string;
}

class LocalPublicStorageAdapter implements StorageAdapter {
  readonly provider = 'local' as const;

  async putObject(params: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<MediaAssetRef> {
    return {
      key: params.key,
      url: this.getPublicUrl(params.key),
      contentType: params.contentType,
      provider: this.provider,
    };
  }

  getPublicUrl(key: string): string {
    if (key.startsWith('/') || key.startsWith('http://') || key.startsWith('https://')) {
      return key;
    }
    return `/api/assets/${encodeURIComponent(key)}`;
  }
}

class ObjectStorageConfiguredAdapter implements StorageAdapter {
  readonly provider: 'r2' | 's3';
  private readonly publicBaseUrl: string;

  constructor(provider: 'r2' | 's3', publicBaseUrl: string) {
    this.provider = provider;
    this.publicBaseUrl = publicBaseUrl.replace(/\/+$/, '');
  }

  async putObject(params: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<MediaAssetRef> {
    const endpoint = process.env['STORAGE_ENDPOINT']?.replace(/\/+$/, '');
    const bucket = process.env['STORAGE_BUCKET'];
    if (!endpoint || !bucket) {
      throw new Error('Object storage endpoint and bucket must be configured.');
    }
    const targetUrl = `${endpoint}/${bucket}/${params.key.replace(/^\/+/, '')}`;
    const headers: Record<string, string> = {
      'Content-Type': params.contentType,
    };
    const bearer = process.env['STORAGE_BEARER_TOKEN'];
    if (bearer) {
      headers['Authorization'] = `Bearer ${bearer}`;
    }
    const res = await fetch(targetUrl, {
      method: 'PUT',
      headers,
      body: new Uint8Array(params.body),
    });
    if (!res.ok) {
      throw new Error(`Object storage upload failed (HTTP ${res.status})`);
    }
    return {
      key: params.key,
      url: this.getPublicUrl(params.key),
      contentType: params.contentType,
      provider: this.provider,
    };
  }

  getPublicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key.replace(/^\/+/, '')}`;
  }
}

export function createStorageAdapter(): StorageAdapter {
  const provider = (process.env['STORAGE_PROVIDER'] || 'local').toLowerCase();
  const publicBase = process.env['STORAGE_PUBLIC_URL'] || '';
  if ((provider === 'r2' || provider === 's3') && publicBase) {
    return new ObjectStorageConfiguredAdapter(provider, publicBase);
  }
  return new LocalPublicStorageAdapter();
}
