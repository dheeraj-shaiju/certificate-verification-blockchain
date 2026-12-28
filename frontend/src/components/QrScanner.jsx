/**
 * Reads a certificate QR code with the camera, or from a saved QR image.
 * Calls onScan(text) once with whatever the QR code contains.
 */
import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, ImageUp } from 'lucide-react';

const MAX_IMAGE_SIDE = 1200; // large photos are shrunk before reading, to keep it fast

// Draws a video frame or an image on a canvas and looks for a QR code in it.
function readQr(source, width, height, canvas) {
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#ffffff'; // transparent images get a white background
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(pixels.data, pixels.width, pixels.height)?.data || null;
}

export default function QrScanner({ onScan, disabled }) {
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [error, setError] = useState('');
  const videoRef = useRef(null);
  const imageInputRef = useRef(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  // Runs while the camera is on. The cleanup function always switches the camera off.
  useEffect(() => {
    if (!isCameraOn) return undefined;
    let stopped = false;
    let stream = null;
    let timer = null;
    const canvas = document.createElement('canvas');

    function scanFrame() {
      if (stopped) return;
      const video = videoRef.current;
      if (video?.videoWidth) {
        const text = readQr(video, video.videoWidth, video.videoHeight, canvas);
        if (text) {
          setIsCameraOn(false);
          onScanRef.current(text);
          return;
        }
      }
      timer = setTimeout(scanFrame, 200); // five tries per second
    }

    async function start() {
      try {
        if (!navigator.mediaDevices) throw new Error('No camera access');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }, // the back camera on phones
        });
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        scanFrame();
      } catch {
        if (stopped) return;
        setError('The camera could not be opened. Allow camera access, or upload the QR image.');
        setIsCameraOn(false);
      }
    }
    start();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [isCameraOn]);

  async function handleImage(event) {
    const file = event.target.files?.[0];
    event.target.value = ''; // lets the same file be chosen again
    if (!file) return;
    setError('');
    setIsCameraOn(false);
    try {
      const image = await createImageBitmap(file);
      const text = readQr(image, image.width, image.height, document.createElement('canvas'));
      image.close();
      if (text) onScan(text);
      else setError('No QR code was found in this image. Try a clearer or closer picture.');
    } catch {
      setError('This file could not be opened as an image.');
    }
  }

  return (
    <div className="qr-scanner">
      <div className="scan-window">
        {isCameraOn ? (
          <video ref={videoRef} muted playsInline aria-label="Camera view" />
        ) : (
          <p>Turn on the camera and point it at the QR code on the certificate.</p>
        )}
      </div>

      {error && (
        <p className="form-alert" role="alert">
          {error}
        </p>
      )}

      <div className="scan-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={disabled}
          onClick={() => {
            setError('');
            setIsCameraOn((on) => !on);
          }}
        >
          {isCameraOn ? (
            <CameraOff size={16} aria-hidden="true" />
          ) : (
            <Camera size={16} aria-hidden="true" />
          )}
          {isCameraOn ? 'Stop camera' : 'Scan with camera'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={disabled}
          onClick={() => imageInputRef.current?.click()}
        >
          <ImageUp size={16} aria-hidden="true" />
          Upload QR image
        </button>
        <input ref={imageInputRef} type="file" accept="image/*" onChange={handleImage} hidden />
      </div>
    </div>
  );
}
