import type { AIConfig, RequestCost } from '../../../db/characterTypes';
import { lookupNanoGPTCharge, type BillingRecord } from '../../../services/providers/nanoGPTBilling';
import type { ChatMessage } from '../types';

export function createMessageBilling(
  config: AIConfig,
  history: { current: ChatMessage[] },
  mounted: { current: boolean },
  setHistory: (messages: ChatMessage[]) => void,
  persist: (message: ChatMessage) => void,
) {
  const records: { cost: RequestCost | null; lookup?: Promise<RequestCost | null> }[] = [];

  function collect({ cost, requestId }: BillingRecord) {
    const lookup = requestId && (!cost || cost.estimated)
      ? lookupNanoGPTCharge(config, requestId)
      : undefined;
    records.push({ cost, lookup });
  }

  function attach(message: ChatMessage) {
    if (!records.length) return message;
    const batch = message.stats?.agentRun ? records.slice() : records.splice(0);
    const costs = batch.map((record) => record.cost);
    batch.forEach(({ lookup }, index) => {
      if (!lookup) return;
      void lookup.then((charge) => {
        if (!charge || !mounted.current) return;
        const current = history.current.find((row) => row.id === message.id);
        if (!current) return;
        costs[index] = charge;
        const updated = { ...current, stats: { ...current.stats, costs: [...costs] } };
        history.current = history.current.map((row) => row === current ? updated : row);
        setHistory(history.current);
        persist(updated);
      });
    });
    return { ...message, stats: { ...message.stats, costs: [...costs] } };
  }

  return { collect, attach };
}

export function formatCosts(costs: (RequestCost | null)[]): string[] {
  const lines: string[] = [];
  const partial = costs.includes(null);
  for (const currency of ['USD', 'XNO']) {
    const charges = costs.filter((cost): cost is RequestCost => cost?.currency === currency);
    if (!charges.length) continue;
    const total = charges.reduce((sum, charge) => sum + charge.amount, 0);
    const label = charges.some((charge) => charge.estimated) ? 'Estimated cost' : 'Cost';
    const format = (value: number) => value.toLocaleString(undefined, { maximumSignificantDigits: 8 }) + ' ' + currency;
    lines.push(label + (partial ? ' (partial)' : '') + ': ' + format(total));
    if (charges.every((charge) => charge.cacheCost !== undefined) && !partial) {
      const cache = charges.reduce((sum, charge) => sum + (charge.cacheCost ?? 0), 0);
      if (cache > 0) lines.push('Cache cost: ' + format(cache));
    }
  }
  return lines.length ? lines : ['Cost unavailable'];
}
