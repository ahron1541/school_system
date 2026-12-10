import { useEffect, useState, useSyncExternalStore } from 'react';
import {subscribePhotos,versionedPhoto} from '../lib/photoVersion';
import { Skeleton } from './Loading';

function ImageState({ src, alt, fallback, className }) {
  const [state, setState] = useState(src ? 'loading' : 'failed');
  useEffect(() => {
    if (state !== 'loading') return;
    const timeout = setTimeout(() => setState('failed'), 8000);
    return () => clearTimeout(timeout);
  }, [state]);
  return <span className={'photo-frame ' + className} aria-busy={state === 'loading' || undefined}>
    {state === 'loading' && <Skeleton className="photo-skeleton" />}
    {src && <img src={src} alt={alt} style={state==='failed'?{display:'none'}:undefined} className={state !== 'ready' ? 'photo-pending' : 'photo-ready'} onLoad={() => setState('ready')} onError={() => setState('failed')} />}
    {state === 'failed' && <span className="photo-fallback">{fallback}</span>}
  </span>;
}

export default function Photo({ src, alt = '', fallback, className = '' }) {
  const current=useSyncExternalStore(subscribePhotos,()=>versionedPhoto(src),()=>src);
  return <ImageState key={current || 'missing'} src={current} alt={alt} fallback={fallback} className={className} />;
}
