const versions=new Map(),listeners=new Set();
const key=src=>typeof src==='string'&&src.startsWith('/api/students/')?src.split('?')[0]:'';
export function invalidatePhoto(src){const id=key(src);if(!id)return;versions.set(id,String(Date.now()));if(versions.size>100)versions.delete(versions.keys().next().value);for(const listener of listeners)listener();}
export function subscribePhotos(listener){listeners.add(listener);return()=>listeners.delete(listener);}
export function versionedPhoto(src){const version=versions.get(key(src));if(!version)return src;const [base,query='']=src.split('?'),params=new URLSearchParams(query);params.set('v',version);return base+'?'+params;}
