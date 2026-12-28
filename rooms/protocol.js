export const alphabet='23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
export const encode=s=>new TextEncoder().encode(s);
export async function digest(s) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encode(s))));
}
export function json(body,status=200,headers={}) {
  return Response.json(body,{status,headers:{'Cache-Control':'private, no-store',...headers}});
}
export function fail(error,status=400,data={}) {
  return {error,status,...data};
}
export const phrases=['nice','wait','ready','oops','gg','again'];
export const validSlot=x=>typeof x==='string' && /^[a-f0-9]{24}$/.test(x);
export const validEpoch=x=>typeof x==='string' && /^[a-f0-9]{32}$/.test(x);
export const validId=x=>typeof x==='string' && /^[\w-]{1,64}$/.test(x);
