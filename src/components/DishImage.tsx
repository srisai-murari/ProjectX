import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const FIRESTORE_PHOTO_PREFIX = 'firestore-photo:';

// In-memory cache so each Firestore dish photo is fetched at most once per browser tab
const photoCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string | null>>();

export function primeDishPhotoCache(photoId: string, dataUrl: string): void {
  photoCache.set(photoId, dataUrl);
}

async function loadFirestoreDishPhoto(photoId: string): Promise<string | null> {
  const cached = photoCache.get(photoId);
  if (cached) return cached;

  const existingPromise = inflightRequests.get(photoId);
  if (existingPromise) return existingPromise;

  const promise = getDoc(doc(db, 'dishPhotos', photoId))
    .then((snap) => {
      if (!snap.exists()) return null;
      const data = snap.data() as { dataUrl?: unknown };
      if (typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
        photoCache.set(photoId, data.dataUrl);
        return data.dataUrl;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightRequests.delete(photoId);
    });

  inflightRequests.set(photoId, promise);
  return promise;
}

interface DishImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
}

export const DishImage: React.FC<DishImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackIcon = 'restaurant',
}) => {
  const isFirestorePhoto = src.startsWith(FIRESTORE_PHOTO_PREFIX);
  const photoId = isFirestorePhoto ? src.slice(FIRESTORE_PHOTO_PREFIX.length) : null;

  const [resolvedSrc, setResolvedSrc] = useState<string>(() => {
    if (!isFirestorePhoto) return src;
    return photoId ? (photoCache.get(photoId) ?? '') : '';
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!isFirestorePhoto) {
      setResolvedSrc(src);
      return;
    }
    if (!photoId) {
      setResolvedSrc('');
      setFailed(true);
      return;
    }
    const cached = photoCache.get(photoId);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }

    let cancelled = false;
    setResolvedSrc('');
    void loadFirestoreDishPhoto(photoId).then((url) => {
      if (cancelled) return;
      if (url) {
        setResolvedSrc(url);
      } else {
        setFailed(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isFirestorePhoto, photoId, src]);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`bg-gradient-to-br from-light-surface-container to-light-surface-container-high flex flex-col items-center justify-center text-light-primary select-none ${className}`}
      >
        <span className="material-symbols-outlined text-2xl opacity-75" aria-hidden="true">
          {fallbackIcon}
        </span>
      </div>
    );
  }

  if (isFirestorePhoto && !resolvedSrc) {
    return (
      <div
        aria-label={alt}
        className={`bg-light-surface-container animate-pulse ${className}`}
      />
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
