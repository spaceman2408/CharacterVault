import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { ChatOwnerType } from '../../db/characterTypes';
import { reviewStore } from '../../services/agentReviewStore';
import { isBorrowed, subscribeBorrowed, watchOtherTabs, workingInAnotherTab } from '../session/runLock';
import { isAgentWorking, subscribeSessions } from '../session/sessions';
import { AGENT_NAME } from '../../utils/agentName';

/** Only while another tab works, in case it is closed without saying so. */
const OTHER_TAB_CHECK_MS = 2000;

export function useAgentWorking(ownerType: ChatOwnerType, ownerId: string | undefined): boolean {
  return useSyncExternalStore(
    subscribeSessions,
    useCallback(() => !!ownerId && isAgentWorking(ownerType, ownerId), [ownerId, ownerType]),
  );
}

/** A run in another item's chat is changing this one. */
export function useChangedFromAnotherChat(ownerType: ChatOwnerType, ownerId: string): boolean {
  return useSyncExternalStore(subscribeBorrowed, () => isBorrowed({ ownerType, ownerId }));
}

export function useWorkingInAnotherTab(ownerType: ChatOwnerType, ownerId: string, onFinished: () => void): boolean {
  const [elsewhere, setElsewhere] = useState(false);
  useEffect(() => {
    let left = false;
    const thread = { ownerType, ownerId };
    const check = async () => {
      const working = await workingInAnotherTab(thread).catch(() => false);
      if (!left) setElsewhere(working);
    };
    void check();
    const stop = watchOtherTabs(thread, (running) => {
      setElsewhere(running);
      if (!running) onFinished();
    });
    return () => {
      left = true;
      setElsewhere(false);
      stop();
    };
  }, [onFinished, ownerId, ownerType]);

  useEffect(() => {
    if (!elsewhere) return;
    const timer = setInterval(() => {
      void workingInAnotherTab({ ownerType, ownerId }).catch(() => false).then((working) => {
        if (working) return;
        setElsewhere(false);
        onFinished();
      });
    }, OTHER_TAB_CHECK_MS);
    return () => clearInterval(timer);
  }, [elsewhere, onFinished, ownerId, ownerType]);
  return elsewhere;
}

const count = (n: number, total: number) => (total === 1 ? 'it' : n === total ? `all ${total}` : `${n} of them`);

/** What a delete confirm warns about when the agent is working on an item or its changes wait for review. */
export function useAgentDeleteNote(
  ownerType: ChatOwnerType,
  ids: readonly string[],
): { warning: string; working: boolean } {
  const key = ids.join('\n');
  const working = useSyncExternalStore(
    subscribeSessions,
    () => ids.filter((id) => isAgentWorking(ownerType, id)).length,
  );
  const borrowed = useSyncExternalStore(
    subscribeBorrowed,
    () => ids.filter((ownerId) => isBorrowed({ ownerType, ownerId })).length,
  );
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    let left = false;
    const owners = key ? key.split('\n') : [];
    void Promise.all(owners.map((ownerId) => reviewStore.hasChangesFor({ ownerType, ownerId }).catch(() => false)))
      .then((found) => { if (!left) setWaiting(found.filter(Boolean).length); });
    return () => { left = true; };
  }, [key, ownerType, working]);
  const warning = [
    working > 0 && `${AGENT_NAME} is still working on ${count(working, ids.length)} and will stop.`,
    borrowed > 0 && `${AGENT_NAME} is changing ${count(borrowed, ids.length)} from another chat, and those changes will be lost.`,
    waiting > 0 && (ids.length === 1
      ? `It has changes from ${AGENT_NAME} waiting for review.`
      : `Changes from ${AGENT_NAME} are waiting for review in ${count(waiting, ids.length)}.`),
  ].filter(Boolean).join(' ');
  return { warning, working: working > 0 };
}
