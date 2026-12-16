import type { AIConfig, RequestCost } from '../../db/characterTypes';

export interface BillingRecord {
  requestId: string | null;
  cost: RequestCost | null;
}

function amount(value: unknown): number | undefined {
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value)) value = Number(value);
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function readCost(value: unknown, currency: unknown): RequestCost | null {
  const charge = amount(value);
  if (charge === undefined || (currency !== 'USD' && currency !== 'XNO')) return null;
  return { amount: charge, currency };
}

export class NanoGPTBilling {
  readonly record: BillingRecord;

  constructor(requestId: string | null) {
    this.record = { requestId, cost: null };
  }

  read(data: { usage?: unknown; x_nanogpt_pricing?: unknown }) {
    if (!data.usage && !data.x_nanogpt_pricing) return;
    const usage = data.usage as Record<string, unknown> | undefined;
    const pricing = data.x_nanogpt_pricing as Record<string, unknown> | undefined;
    if (typeof pricing?.requestId === 'string' && pricing.requestId) {
      this.record.requestId = pricing.requestId;
    }
    const reported = readCost(usage?.cost, usage?.currency);
    const previous = this.record.cost;
    const cost = reported ?? previous ?? readCost(pricing?.cost ?? pricing?.amount, pricing?.currency);
    if (!cost) return;
    if (!reported && !previous && pricing?.isEstimate === true) cost.estimated = true;
    const cacheCost = amount(pricing?.cacheCost);
    if (cacheCost !== undefined && (pricing?.currency ?? usage?.currency) === cost.currency) {
      cost.cacheCost = cacheCost;
    } else if (previous?.currency === cost.currency && previous.cacheCost !== undefined && !previous.estimated) {
      cost.cacheCost = previous.cacheCost;
    }
    this.record.cost = cost;
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function lookupNanoGPTCharge(
  { baseUrl, apiKey }: Pick<AIConfig, 'baseUrl' | 'apiKey'>,
  requestId: string,
): Promise<RequestCost | null> {
  if (!apiKey || !/^[a-zA-Z0-9_-]+$/.test(requestId)) return null;
  try {
    const url = new URL(baseUrl);
    if (url.protocol !== 'https:' || !['nano-gpt.com', 'api.nano-gpt.com'].includes(url.hostname)) return null;
    const endpoint = new URL('/api/v1/usage/requests/' + requestId, url.origin);
    await sleep(2000);
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await fetch(endpoint, {
        headers: { Authorization: 'Bearer ' + apiKey },
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
        cache: 'no-store',
      });
      if (response.ok) {
        const data = await response.json();
        if (data.request_id !== requestId) return null;
        return readCost(data.cost, data.currency);
      }
      if (attempt || response.status !== 404) return null;
      const retry = Number(response.headers.get('Retry-After') ?? 30);
      if (!Number.isFinite(retry) || retry > 120) return null;
      await sleep(Math.max(30, retry) * 1000 + Math.random() * 1000);
    }
  } catch {
    // Billing may be unavailable to browser clients even when inference succeeded.
  }
  return null;
}
