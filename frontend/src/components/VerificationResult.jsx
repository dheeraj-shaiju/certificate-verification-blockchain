/**
 * Shows the backend's answer after checking a certificate.
 * status is one of: VALID, TAMPERED, REVOKED, NOT_FOUND, INVALID_QR or ERROR.
 */
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ExternalLink,
  SearchX,
  ShieldAlert,
} from 'lucide-react';
import { ipfsUrl } from '../services/api';
import { tokenUrl, transactionUrl } from '../utils/explorer';
import { formatDateTime } from '../utils/formatters';

const LOOKS = {
  VALID: { title: 'Certificate is genuine', tone: 'good', icon: CheckCircle2 },
  TAMPERED: { title: 'Certificate does not match', tone: 'bad', icon: ShieldAlert },
  REVOKED: { title: 'Certificate has been revoked', tone: 'bad', icon: Ban },
  NOT_FOUND: { title: 'Certificate not found', tone: 'warn', icon: SearchX },
  INVALID_QR: { title: 'Not a CertVerify QR code', tone: 'warn', icon: SearchX },
  ERROR: { title: 'Could not complete the check', tone: 'warn', icon: AlertTriangle },
};

function OutLink({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="ipfs-link">
      <ExternalLink size={14} aria-hidden="true" />
      {children}
    </a>
  );
}

export default function VerificationResult({ result, seconds }) {
  const { title, tone, icon: Icon } = LOOKS[result.status] || LOOKS.ERROR;
  const { certificate, blockchain } = result;

  return (
    <div className={`verify-result verify-${tone}`}>
      <h2>
        <Icon size={24} aria-hidden="true" />
        {title}
      </h2>
      <p>{result.message}</p>
      {result.tamperReason && <p>{result.tamperReason}</p>}

      {/* These details come from the college's record, never from the scanned QR code,
          because anyone can print a QR code with a different name in it. */}
      {blockchain && (
        <>
          <h3>College record</h3>
          {result.status === 'VALID' && (
            <p className="field-hint">
              Check that these details match the certificate you were given.
            </p>
          )}
          <dl className="details-list">
            {certificate?.studentName && (
              <div>
                <dt>Student name</dt>
                <dd>{certificate.studentName}</dd>
              </div>
            )}
            {certificate?.studentRegNo && (
              <div>
                <dt>Student ID</dt>
                <dd className="code">{certificate.studentRegNo}</dd>
              </div>
            )}
            {certificate?.course && (
              <div>
                <dt>Course</dt>
                <dd>{certificate.course}</dd>
              </div>
            )}
            {certificate?.graduationYear && (
              <div>
                <dt>Graduation year</dt>
                <dd>{certificate.graduationYear}</dd>
              </div>
            )}
            {certificate?.institutionName && (
              <div className="details-wide">
                <dt>Issued by</dt>
                <dd>{certificate.institutionName}</dd>
              </div>
            )}
            <div>
              <dt>Token ID</dt>
              <dd className="code">#{blockchain.tokenId}</dd>
            </div>
            <div>
              <dt>Recorded on blockchain</dt>
              <dd>{formatDateTime(blockchain.issuedAtIso)}</dd>
            </div>
          </dl>
          {!certificate?.studentName && (
            <p className="field-hint">
              The student’s details are not saved on the server. Open the original PDF to compare.
            </p>
          )}
          <div className="verify-links">
            <OutLink href={ipfsUrl(blockchain.cid)}>Open the original PDF</OutLink>
            <OutLink
              href={
                certificate?.transactionHash
                  ? transactionUrl(certificate.transactionHash)
                  : tokenUrl(blockchain.contractAddress, blockchain.tokenId)
              }
            >
              View on Etherscan
            </OutLink>
          </div>
        </>
      )}

      {seconds !== null && <p className="field-hint">Checked in {seconds.toFixed(1)} seconds</p>}
    </div>
  );
}
