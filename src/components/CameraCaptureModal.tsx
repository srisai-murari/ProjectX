import React, { useEffect, useRef, useState } from 'react';
import { captureVideoFrame } from '../utils/imageProcessor';

interface CameraCaptureModalProps {
  onCapture: (dataUrl: string) => void;
  onClose: () => void;
  onFallbackFilePick?: () => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  onCapture,
  onClose,
  onFallbackFilePick,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };

    const startCamera = async () => {
      setCameraReady(false);
      setErrorMsg(null);
      stopStream();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setErrorMsg(
          'Live camera preview is not supported in this browser. Use "Choose Photo from Device" instead.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 960 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          if (!cancelled) setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(
            'Camera permission was denied or no camera was detected. Allow camera access or upload a photo from your device.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode]);

  const handleCapture = () => {
    if (!videoRef.current || !cameraReady) return;
    try {
      const dataUrl = captureVideoFrame(videoRef.current);
      onCapture(dataUrl);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not capture photo.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
      className="fixed inset-0 z-50 bg-light-on-surface/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-light-outline-variant flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-lg text-light-primary" aria-hidden="true">
              photo_camera
            </span>
            <h2
              id="camera-modal-title"
              className="font-headline text-lg font-bold text-light-on-surface"
            >
              Capture Dish Photo
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="p-1.5 rounded-full text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="relative bg-black aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
          {errorMsg ? (
            <div className="p-6 text-center flex flex-col items-center gap-3 text-white">
              <span className="material-symbols-outlined text-3xl opacity-80" aria-hidden="true">
                no_photography
              </span>
              <p className="font-body text-xs opacity-90 text-pretty">{errorMsg}</p>
              {onFallbackFilePick && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onFallbackFilePick();
                  }}
                  className="px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-body text-xs font-semibold cursor-pointer"
                >
                  Choose Photo from Device
                </button>
              )}
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {!cameraReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white font-body text-xs">
                  Starting camera...
                </div>
              )}
            </>
          )}
        </div>

        <div className="p-4 flex items-center justify-between gap-2 bg-light-surface-container-lowest">
          <button
            type="button"
            onClick={() =>
              setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
            }
            disabled={Boolean(errorMsg)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-body text-xs font-semibold text-light-on-surface cursor-pointer disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              cameraswitch
            </span>
            <span>Flip</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low font-body text-xs font-medium text-light-on-surface cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!cameraReady || Boolean(errorMsg)}
              onClick={handleCapture}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                camera
              </span>
              <span>Capture Photo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
