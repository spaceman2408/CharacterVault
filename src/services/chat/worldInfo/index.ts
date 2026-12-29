export {
  collectEntries,
  toWorldInfoEntry,
  WI_POSITION,
  type MatchSource,
  type WorldInfoBookSource,
  type WorldInfoEntry,
  type WorldInfoPosition,
  type WorldInfoTrigger,
} from './entries';
export {
  scanWorldInfo,
  worldInfoBudget,
  type ScanMessage,
  type WorldInfoActivation,
  type WorldInfoScanInput,
  type WorldInfoScanResult,
  type WorldInfoSkip,
} from './scan';
export { replayTimedEffects, type ActivationEvent, type TimedStatus } from './timedEffects';
export {
  buildInsertions,
  EMPTY_WORLD_INFO,
  type DepthInjection,
  type DepthRole,
  type WorldInfoInsertions,
} from './insertions';
