const day=86400000;
export function monday(time=Date.now()) {
  const local=new Date(time+8*3600000);
  return new Date(local.getTime()-((local.getUTCDay()+6)%7)*day).toISOString().slice(0,10);
}
export function validWeek(date) {
  return typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && monday(Date.parse(date))===date;
}
export function stream(week,kind) {
  let n=2166136261;
  for (const ch of 'office/1/'+week+'/'+kind) n=Math.imul(n^ch.charCodeAt(0),16777619);
  return ()=>{
    n=(Math.imul(1664525,n)+1013904223)>>>0;
    return n/4294967296;
  };
}
export function weeklyStreams(week) {
  if (!validWeek(week)) throw Error('Invalid week');
  const sources={};
  for (const k of ['combat','boss','bonus','reward','visual','perks','combo']) sources[k]=stream(week,k);
  // One row per admitted regular wave. Full board defers the row without
  // consuming it. Pressure changes interval and type thresholds, never the draws.
  sources.wave=index=>{
    const random=stream(week,'wave/'+index);
    return {interval:random(),type:random(),lane:random()};
  };
  return sources;
}

export class WeeklyClock {
  fraction=0;
  ticks=0;
  inputs=[];
  advance(dt,engine) {
    if (dt>0.5 && engine.state==='playing') engine.togglePause();
    if (engine.state!=='playing') {
      this.inputs=[];
      this.fraction=0;
      return;
    }
    this.fraction+=Math.max(0,dt)*60;
    while (this.fraction>=1-1e-8 && engine.state==='playing') {
      this.fraction--;
      this.ticks++;
      for (const fn of this.inputs.splice(0)) fn();
      engine.update(1/60);
    }
    if (engine.state!=='playing') this.fraction=0;
  }
}
