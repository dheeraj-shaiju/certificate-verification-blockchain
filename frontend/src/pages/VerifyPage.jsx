/**
 * Employer page (/verify). Anyone can open it, no login needed.
 * An employer scans the QR code or uploads the PDF, and the backend checks it
 * against the smart contract on the Sepolia blockchain.
 *
 * A link such as /verify?tokenId=4&cid=... (from a QR code) is checked automatically.
 */
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileText, QrCode, RotateCcw, ShieldCheck } from 'lucide-react';
import FileDropzone from '../components/FileDropzone';
import QrScanner from '../components/QrScanner';
import Spinner from '../components/Spinner';
import VerificationResult from '../components/VerificationResult';
import { verifyPdf, verifyQr } from '../services/api';
import { validatePdfFile } from '../utils/validation';

export default function VerifyPage() {
  const [searchParams] = useSearchParams();
  const linkQuery = searchParams.toString();

  const [mode, setMode] = useState('qr'); // 'qr' or 'pdf'
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [seconds, setSeconds] = useState(null);
  const latestCheck = useRef(0); // ignores the answer of an older check

  // request is a function that asks the backend, e.g. () => verifyQr(text)
  async function runCheck(request) {
    const checkNumber = ++latestCheck.current;
    const startedAt = performance.now();
    setIsChecking(true);
    setResult(null);

    let answer;
    let time = null;
    try {
      answer = await request();
      time = (performance.now() - startedAt) / 1000;
    } catch (error) {
      answer = { status: 'ERROR', message: error.message };
    }
    if (checkNumber !== latestCheck.current) return;
    setResult(answer);
    setSeconds(time);
    setIsChecking(false);
  }

  // Opened from a QR link: check it straight away.
  useEffect(() => {
    const params = new URLSearchParams(linkQuery);
    if (params.has('tokenId') || params.has('cid')) {
      runCheck(() => verifyQr(`${window.location.origin}/verify?${linkQuery}`));
    }
  }, [linkQuery]);

  function startAgain() {
    latestCheck.current += 1;
    setIsChecking(false);
    setResult(null);
    setFile(null);
    setFileError('');
  }

  async function handleFileSelected(selected) {
    const error = await validatePdfFile(selected);
    setFile(error ? null : selected);
    setFileError(error || '');
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    startAgain();
  }

  return (
    <div className="verify-page">
      <header>
        <h1>Verify a certificate</h1>
        <p className="page-description">
          Scan the QR code or upload the PDF you received. It is checked against the college’s
          record on the blockchain.
        </p>
      </header>

      <section className="panel">
        <div className="role-switch" role="group" aria-label="How to verify">
          <button
            type="button"
            className={mode === 'qr' ? 'role-option active' : 'role-option'}
            aria-pressed={mode === 'qr'}
            onClick={() => changeMode('qr')}
          >
            <QrCode size={17} aria-hidden="true" />
            QR code
          </button>
          <button
            type="button"
            className={mode === 'pdf' ? 'role-option active' : 'role-option'}
            aria-pressed={mode === 'pdf'}
            onClick={() => changeMode('pdf')}
          >
            <FileText size={17} aria-hidden="true" />
            PDF file
          </button>
        </div>

        <div aria-live="polite">
          {isChecking && <Spinner label="Checking the blockchain record…" />}
          {result && (
            <>
              <VerificationResult result={result} seconds={seconds} />
              <button type="button" className="btn btn-secondary verify-again" onClick={startAgain}>
                <RotateCcw size={16} aria-hidden="true" />
                Check another certificate
              </button>
            </>
          )}
        </div>

        {!isChecking && !result && mode === 'qr' && (
          <QrScanner onScan={(text) => runCheck(() => verifyQr(text))} />
        )}

        {!isChecking && !result && mode === 'pdf' && (
          <>
            <FileDropzone
              file={file}
              onFileSelected={handleFileSelected}
              onClear={() => setFile(null)}
              error={fileError}
              hint="Upload the original PDF. A scan, photo or re-saved copy will not match."
            />
            <button
              type="button"
              className="btn btn-primary btn-block verify-submit"
              disabled={!file}
              onClick={() => runCheck(() => verifyPdf(file))}
            >
              <ShieldCheck size={16} aria-hidden="true" />
              Verify PDF
            </button>
          </>
        )}
      </section>
    </div>
  );
}
