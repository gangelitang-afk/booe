import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const load = async name => JSON.parse(await readFile(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
export const {categories,works,sections} = await load('catalog');
export const updates = await load('updates');
updates.sort((a,b)=>b.date.localeCompare(a.date));
export const pages = [...works,...sections];
export const games = works.filter(w=>w.type===4).sort((a,b)=>(a.playRank??Infinity)-(b.playRank??Infinity));

// Stable content version, independent of checkout date, Git history and JSON formatting.
export const site = {
  pages: pages.length,
  experiments: works.length-games.length,
  games: games.length,
  site_updated_at: [updates[0]?.date,...works.map(w=>w.publishedAt)].sort().at(-1),
  version: createHash('sha256').update(JSON.stringify({categories,works,sections,updates})).digest('hex').slice(0,16)
};
