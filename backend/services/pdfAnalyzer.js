const crypto = require('crypto');
const zlib = require('zlib');

let pdfParseModule = null;
try {
  pdfParseModule = require('pdf-parse');
} catch {
  pdfParseModule = null;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsExactTerm(haystack, term) {
  const cleanTerm = String(term || '').trim();
  if (cleanTerm.length < 4 || !haystack) return false;
  const pattern = new RegExp(
    `(?<![a-z0-9])${escapeRegex(cleanTerm)}(?![a-z0-9])`,
    'i'
  );
  return pattern.test(haystack);
}

async function extractTextWithPdfParse(buffer) {
  if (!pdfParseModule) return '';
  try {
    if (typeof pdfParseModule.PDFParse === 'function') {
      const parser = new pdfParseModule.PDFParse({ data: new Uint8Array(buffer) });
      try {
        const result = await parser.getText();
        return result?.text || '';
      } finally {
        await parser.destroy().catch(() => {});
      }
    }
    if (typeof pdfParseModule === 'function') {
      const result = await pdfParseModule(buffer);
      return result?.text || '';
    }
  } catch {
    // Fall back to raw/zlib extraction if PDF structure was broken by tampering
  }
  return '';
}

function extractFallbackText(buffer) {
  const parts = [];
  const rawLatin1 = buffer.toString('latin1');

  const extractPdfParens = (str) => {
    const matches = str.match(/\(([^()\\]{3,200})\)/g);
    if (!matches) return '';
    return matches.map((m) => m.slice(1, -1)).join(' ');
  };

  parts.push(extractPdfParens(rawLatin1));

  const streamMarker = Buffer.from('stream');
  const endMarker = Buffer.from('endstream');
  let cursor = 0;

  while (cursor < buffer.length) {
    const startIdx = buffer.indexOf(streamMarker, cursor);
    if (startIdx === -1) break;
    let dataStart = startIdx + streamMarker.length;
    if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buffer[dataStart] === 0x0a) dataStart += 1;

    const endIdx = buffer.indexOf(endMarker, dataStart);
    if (endIdx === -1) break;

    const slice = buffer.subarray(dataStart, endIdx);
    cursor = endIdx + endMarker.length;

    if (slice.length > 0 && slice.length < 2 * 1024 * 1024) {
      let inflated = null;
      try {
        inflated = zlib.inflateSync(slice);
      } catch {
        try {
          inflated = zlib.inflateRawSync(slice);
        } catch {
          inflated = null;
        }
      }
      if (inflated) {
        parts.push(extractPdfParens(inflated.toString('latin1')));
      }
    }
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

async function extractPdfText(buffer) {
  const parsed = await extractTextWithPdfParse(buffer);
  if (parsed && parsed.trim().length >= 10) {
    return parsed.replace(/\s+/g, ' ').trim();
  }
  const fallback = extractFallbackText(buffer);
  return `${parsed} ${fallback}`.replace(/\s+/g, ' ').trim();
}

function extractNormalizedTokens(text, maxTokens = 300) {
  const tokens = new Set();
  const words = String(text || '')
    .toLowerCase()
    .match(/[a-z0-9]{3,}/g);
  if (!words) return [];
  for (const w of words) {
    tokens.add(w);
    if (tokens.size >= maxTokens) break;
  }
  return Array.from(tokens);
}

function extractRegisterNo(text) {
  const match = String(text || '').match(
    /register\s*no\.?\s*[:\-]?\s*([a-z0-9][a-z0-9\-\/]{3,})/i
  );
  return match ? match[1].trim().toUpperCase() : null;
}

function computeChunkFingerprints(buffer, maxChunks = 250) {
  const hashes = new Set();
  let start = 0;

  for (let i = 0; i < buffer.length; i++) {
    const len = i - start + 1;
    const isBoundary =
      (len >= 64 && buffer[i] === 0x0a) ||
      (len >= 128 && ((buffer[i] * 31 + (buffer[i - 1] || 0)) & 0xff) === 0) ||
      len >= 512 ||
      i === buffer.length - 1;

    if (isBoundary) {
      if (len >= 24) {
        const digest = crypto
          .createHash('sha256')
          .update(buffer.subarray(start, i + 1))
          .digest('hex')
          .slice(0, 12);
        hashes.add(digest);
      }
      start = i + 1;
    }
  }

  const sorted = Array.from(hashes).sort();
  return sorted.slice(0, maxChunks);
}

function jaccardSimilarity(arrA, arrB) {
  if (!arrA?.length || !arrB?.length) return 0;
  const setA = new Set(arrA);
  const setB = new Set(arrB);
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

async function analyzePdfBuffer(buffer) {
  const text = await extractPdfText(buffer);
  return {
    text,
    textTokens: extractNormalizedTokens(text),
    extractedRegNo: extractRegisterNo(text),
    chunkFingerprints: computeChunkFingerprints(buffer),
  };
}

async function findTamperedMatch(uploadedBuffer, records) {
  if (!Array.isArray(records) || records.length === 0) return null;

  const uploaded = await analyzePdfBuffer(uploadedBuffer);
  let bestMatch = null;

  for (const record of records) {
    if (!record?.tokenId) continue;

    let score = 0;
    let reason = null;

    const textSim = jaccardSimilarity(uploaded.textTokens, record.textTokens);
    const chunkSim = jaccardSimilarity(
      uploaded.chunkFingerprints,
      record.chunkFingerprints
    );

    const hasCertId = containsExactTerm(uploaded.text, record.certificateId);
    const hasIpfsCid = containsExactTerm(uploaded.text, record.ipfsCID);
    const hasRegNo = containsExactTerm(uploaded.text, record.studentRegNo);
    const hasStudentName = containsExactTerm(uploaded.text, record.studentName);

    if (hasCertId) {
      score = 1.0;
      reason = 'Certificate ID matches an issued certificate, but the PDF file was modified.';
    } else if (hasIpfsCid) {
      score = 1.0;
      reason = 'IPFS CID matches an issued certificate, but the PDF file was modified.';
    } else if (hasRegNo) {
      score = 0.95;
      reason = 'Student Register No. matches an issued certificate, but the PDF contents were altered.';
    } else {
      const recordReg = (record.studentRegNo || record.extractedRegNo || '').toUpperCase();
      const isDifferentStudent =
        uploaded.extractedRegNo &&
        recordReg &&
        uploaded.extractedRegNo !== recordReg &&
        !hasStudentName;

      if (!isDifferentStudent) {
        if (hasStudentName && textSim >= 0.5) {
          score = 0.85 + textSim * 0.1;
          reason = 'Student name and document content match an issued certificate, but the PDF was modified.';
        } else if (chunkSim >= 0.5) {
          score = 0.8 + chunkSim * 0.15;
          reason = 'PDF binary structure matches an issued certificate with unauthorized modifications.';
        } else if (
          uploaded.textTokens.length >= 8 &&
          (record.textTokens?.length || 0) >= 8 &&
          textSim >= 0.72
        ) {
          score = 0.75 + textSim * 0.15;
          reason = 'PDF text closely matches an issued certificate, but its cryptographic fingerprint does not match.';
        }
      }
    }

    if (score > 0 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { record, score, reason };
    }
  }

  return bestMatch;
}

module.exports = {
  analyzePdfBuffer,
  findTamperedMatch,
};