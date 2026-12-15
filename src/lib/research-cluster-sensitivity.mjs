import { planResearchClusterZPower } from './research-cluster-power.mjs';

/** Parse 2–10 distinct ICCs specified by the researcher. */
export function parseClusterIccScenarios(text) {
  if (typeof text !== 'string' || text.length > 500) throw new Error('Invalid ICC scenario input.');
  const values = text.trim().split(/\r?\n/).map(line => {
    const value = line.trim();
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) throw new Error('Enter one numeric ICC per line.');
    const parsed = Number(value);
    if (parsed === 0 && /[1-9]/.test(value.split(/[eE]/)[0])) throw new Error('ICC underflows the supported numeric precision.');
    return parsed;
  });
  if (values.length < 2 || values.length > 10 || new Set(values).size !== values.length || values.some(value => !Number.isFinite(value) || value < 0 || value >= 1)) throw new Error('Enter 2–10 distinct ICCs from zero to less than one.');
  return values;
}

/** @param {{iccText:string,effect:number,clusterSize:number,alpha:number,targetPower:number,clusterAttritionBasisPoints?:number}} options */
export function planClusterIccSensitivity({ iccText, effect, clusterSize, alpha, targetPower, clusterAttritionBasisPoints = 0 }) {
  if (!Number.isFinite(effect) || effect <= 0 || effect > 10 || !Number.isSafeInteger(clusterSize) || clusterSize < 2 || clusterSize > 1000 || !Number.isFinite(alpha) || alpha < .001 || alpha > .2 || !Number.isFinite(targetPower) || targetPower < .5 || targetPower > .999 || !Number.isSafeInteger(clusterAttritionBasisPoints) || clusterAttritionBasisPoints < 0 || clusterAttritionBasisPoints > 9500) throw new Error('Invalid shared cluster planning assumptions.');
  return parseClusterIccScenarios(iccText).map(icc => ({ icc, ...planResearchClusterZPower({ effect, clusterSize, alpha, targetPower, icc, clusterAttritionBasisPoints }) }));
}
