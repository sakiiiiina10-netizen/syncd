import { useState, useRef } from 'react';
import { X, AlertCircle, FileSpreadsheet, Download, CheckCircle2, Upload, Camera, ScanLine } from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase } from '@/lib/supabase';
import { CLASSES, STREAMS, SCIENCE_GROUPS, FEE_CATEGORIES, requiresStream, requiresSubjectGroup } from '@/lib/constants';

interface ImportRow {
  admission_number: string;
  name: string;
  class: string;
  section: string;
  stream: string | null;
  subject_group: string | null;
  fathers_name: string | null;
  mothers_name: string | null;
  phone_number: string | null;
  email: string | null;
  fee_category: string;
  second_ward_discount: boolean;
}

interface ParsedRow {
  row: ImportRow;
  rowIndex: number;
  errors: string[];
}

interface BulkImportModalProps {
  onClose: () => void;
  onImported: () => void;
}

const HEADERS = [
  'admission_number', 'name', 'class', 'section', 'stream', 'subject_group',
  'fathers_name', 'mothers_name', 'phone_number', 'email', 'fee_category', 'second_ward_discount',
];

const SAMPLE = [
  {
    admission_number: 'ADM001', name: 'Aarav Sharma', class: 'Class 5', section: 'A',
    stream: '', subject_group: '', fathers_name: 'Rajesh Sharma', mothers_name: 'Sunita Sharma',
    phone_number: '9876543210', email: '', fee_category: 'CIVILIAN', second_ward_discount: 'no',
  },
  {
    admission_number: 'ADM002', name: 'Diya Patel', class: 'Class 11', section: 'B',
    stream: 'Science', subject_group: 'PCB', fathers_name: '', mothers_name: '',
    phone_number: '', email: 'diya@example.com', fee_category: 'PAC/ POLICE', second_ward_discount: 'yes',
  },
];

function normalizeKey(key: string): string {
  return key.toLowerCase().trim().replace(/\s+/g, '_');
}

function str(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function downloadTemplate() {
  const ws = XLSX.utils.json_to_sheet(SAMPLE, { header: HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Students');
  XLSX.writeFile(wb, 'student_import_template.xlsx');
}

/**
 * Parse lines of text (e.g. read from a photo of a register) into student rows.
 * Recognised line shapes:
 *   ADM001, Aarav Sharma, Class 5, A
 *   ADM001 | Aarav Sharma | Class 5 | A
 *   1. Aarav Sharma - 5 A - ADM001
 * Columns may be separated by commas, pipes, tabs or 2+ spaces.
 */
function parseTextToRows(text: string): { rows: Record<string, unknown>[]; skipped: number } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows: Record<string, unknown>[] = [];
  let skipped = 0;

  for (const line of lines) {
    const parts = line.split(/\t|\||,| {2,}/).map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2) { skipped++; continue; }

    // Admission number: token with letters+digits like ADM001, or plain digits >= 3
    const admIdx = parts.findIndex((p) => /^[A-Za-z]{0,5}\d{2,}$/.test(p.replace(/\s/g, '')));
    const admissionNumber = admIdx >= 0 ? parts[admIdx] : '';
    const rest = parts.filter((_, i) => i !== admIdx);

    // Class: "Class 5" or "5" or "Nursery"/"LKG"/"UKG"
    const classIdx = rest.findIndex((p) =>
      /^(class\s*)?\d{1,2}$|^(nursery|lkg|ukg)$/i.test(p)
    );
    const clsRaw = classIdx >= 0 ? rest[classIdx] : '';
    const cls = /^(nursery|lkg|ukg)$/i.test(clsRaw)
      ? clsRaw.toUpperCase()
      : clsRaw ? `Class ${clsRaw.replace(/^class\s*/i, '')}` : '';
    const rest2 = rest.filter((_, i) => i !== classIdx);

    // Section: single letter A-Z (possibly "Sec A" / "Section A")
    const secIdx = rest2.findIndex((p) => /^(sec(tion)?\s*)?[A-Z]$/i.test(p));
    const section = secIdx >= 0 ? rest2[secIdx].replace(/^sec(tion)?\s*/i, '').toUpperCase() : '';
    const rest3 = rest2.filter((_, i) => i !== secIdx);

    // Name is the first remaining token that is not a phone number or email
    const name = rest3.find((p) => /^[A-Za-z .]+$/.test(p) && !/^\d+$/.test(p)) ?? '';

    if (!admissionNumber || !name || !cls || !section) { skipped++; continue; }
    rows.push({ admission_number: admissionNumber, name, class: cls, section });
  }
  return { rows, skipped };
}

async function readImageText(file: File, onProgress?: (pct: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text' && onProgress) onProgress(Math.round(m.progress * 100));
    },
  });
  try {
    const { data } = await worker.recognize(file);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

export default function BulkImportModal({ onClose, onImported }: BulkImportModalProps) {
  const [parsed, setParsed] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [result, setResult] = useState<{ inserted: number; failed: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  const parseRows = (rawRows: Record<string, unknown>[]): ParsedRow[] => {
    return rawRows.map((raw, idx) => {
      const get = (...keys: string[]) => {
        for (const k of keys) {
          const found = Object.keys(raw).find((rk) => normalizeKey(rk) === k);
          if (found !== undefined) return raw[found];
        }
        return undefined;
      };

      const admissionNumber = str(get('admission_number', 'admissionno', 'admission_no', 'admno'));
      const name = str(get('name', 'student_name', 'studentname'));
      const cls = str(get('class'));
      const section = str(get('section')).toUpperCase();
      const stream = str(get('stream'));
      const subjectGroup = str(get('subject_group', 'subjectgroup'));
      const feeCategory = str(get('fee_category', 'feecategory')) || 'CIVILIAN';
      const secondWard = ['yes', 'y', 'true', '1'].includes(str(get('second_ward_discount', 'secondward', 'secondwarddiscount')).toLowerCase());

      const errors: string[] = [];
      if (!admissionNumber) errors.push('Admission number is required');
      if (!name) errors.push('Name is required');
      if (!cls || !CLASSES.includes(cls as never)) errors.push(`Class must be one of: ${CLASSES.join(', ')}`);
      if (!section) errors.push('Section is required');
      const needsStream = requiresStream(cls);
      if (needsStream && !STREAMS.includes(stream as never)) {
        errors.push(`Stream must be one of: ${STREAMS.join(', ')} for Class 11/12`);
      }
      const needsGroup = requiresSubjectGroup(cls, stream);
      if (needsGroup && !SCIENCE_GROUPS.includes(subjectGroup as never)) {
        errors.push(`Subject group must be ${SCIENCE_GROUPS.join(' or ')} for Science stream`);
      }
      if (!FEE_CATEGORIES.includes(feeCategory as never)) {
        errors.push(`Fee category must be one of: ${FEE_CATEGORIES.join(', ')}`);
      }

      const row: ImportRow = {
        admission_number: admissionNumber,
        name,
        class: cls,
        section,
        stream: needsStream ? stream : null,
        subject_group: needsGroup ? subjectGroup : null,
        fathers_name: str(get('fathers_name', 'father', 'fathersname')) || null,
        mothers_name: str(get('mothers_name', 'mother', 'mothersname')) || null,
        phone_number: str(get('phone_number', 'phone', 'phonenumber', 'mobile')) || null,
        email: str(get('email')) || null,
        fee_category: feeCategory,
        second_ward_discount: secondWard,
      };
      return { row, rowIndex: idx + 2, errors };
    });
  };

  const handleFile = async (file: File) => {
    setError(null);
    setResult(null);
    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      if (!sheet) {
        setError('The file has no readable sheet.');
        return;
      }
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (raw.length === 0) {
        setError('No rows found in the file.');
        return;
      }
      setFileName(file.name);
      setParsed(parseRows(raw));
    } catch {
      setError('Could not read that file. Please use a .csv or .xlsx file.');
    }
  };

  const handlePhoto = async (file: File) => {
    setError(null);
    setResult(null);
    setParsed([]);
    setFileName(file.name);
    setScanning(true);
    setScanProgress(0);
    try {
      const text = await readImageText(file, setScanProgress);
      const { rows, skipped } = parseTextToRows(text);
      setScanning(false);
      if (rows.length === 0) {
        setError(
          skipped > 0
            ? 'The photo was read but no complete student rows were found. Each line needs: admission number, name, class and section.'
            : 'Nothing could be read from that photo. Try a clearer, well-lit photo of the list.'
        );
        return;
      }
      setParsed(parseRows(rows));
    } catch {
      setScanning(false);
      setError('Could not read that image. Please try again or use a CSV/Excel file instead.');
    }
  };

  const handleImport = async () => {
    const valid = parsed.filter((p) => p.errors.length === 0);
    if (valid.length === 0) return;

    setImporting(true);
    // Chunked insert keeps request sizes safe for large lists
    const chunkSize = 200;
    let inserted = 0;
    let failed = 0;
    for (let i = 0; i < valid.length; i += chunkSize) {
      const chunk = valid.slice(i, i + chunkSize).map((p) => p.row);
      const { error: insertError } = await supabase.from('students').insert(chunk);
      if (insertError) {
        failed += chunk.length;
      } else {
        inserted += chunk.length;
      }
    }
    setImporting(false);
    setResult({ inserted, failed });
    if (inserted > 0) onImported();
  };

  const validCount = parsed.filter((p) => p.errors.length === 0).length;
  const errorCount = parsed.length - validCount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-gray-900">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Bulk Import Students</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
            <X className="h-6 w-6" />
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            {error}
          </div>
        )}

        {result ? (
          <div className="py-4 text-center">
            <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-green-600" />
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Import complete</h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              {result.inserted} student{result.inserted === 1 ? '' : 's'} added
              {result.failed > 0 ? `, ${result.failed} could not be saved` : ''}.
            </p>
            <button onClick={onClose} className="btn-primary mx-auto mt-6">Done</button>
          </div>
        ) : (
          <>
            {/* Option A: photo scan */}
            <div className="mb-4 rounded-xl border border-violet-200 bg-violet-50 p-4 dark:border-violet-900 dark:bg-violet-950/40">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-violet-900 dark:text-violet-200">
                    <Camera className="h-4 w-4" />
                    Option A — Upload a photo of the register
                  </h3>
                  <p className="mt-1 text-sm text-violet-800/80 dark:text-violet-300/80">
                    The app reads the photo itself and fills in the records. Each line should have:
                    admission number, name, class and section.
                  </p>
                  {scanning && (
                    <div className="mt-3">
                      <div className="flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-violet-300">
                        <ScanLine className="h-4 w-4 animate-pulse" />
                        Reading photo... {scanProgress}%
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-violet-200 dark:bg-violet-900">
                        <div
                          className="h-full rounded-full bg-violet-600 transition-all"
                          style={{ width: `${scanProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
                <input
                  ref={photoRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handlePhoto(file);
                  }}
                  className="hidden"
                />
                <button
                  onClick={() => photoRef.current?.click()}
                  disabled={scanning}
                  className="btn-primary flex-shrink-0 bg-violet-600 text-sm hover:bg-violet-700"
                >
                  <Camera className="h-4 w-4" />
                  {scanning ? 'Reading...' : 'Choose Photo'}
                </button>
              </div>
            </div>

            {/* Option B: file upload */}
            <div className="mb-4 rounded-xl border border-gray-200 p-4 dark:border-gray-800">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
                    <Upload className="h-4 w-4" />
                    Option B — Upload CSV or Excel
                  </h3>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Supported: .xlsx, .xls, .csv. Required columns: admission_number, name, class, section.
                  </p>
                </div>
                <button onClick={downloadTemplate} className="btn-secondary flex-shrink-0 text-sm">
                  <Download className="h-4 w-4" />
                  Template
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }}
                className="mt-3 block w-full cursor-pointer rounded-xl border border-gray-300 p-2.5 text-sm text-gray-600 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-blue-700 dark:border-gray-700 dark:text-gray-300"
              />
            </div>

            {/* Preview */}
            {parsed.length > 0 && (
              <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                    Check and import
                  </h3>
                  <div className="flex gap-2 text-xs">
                    <span className="rounded-full bg-green-50 px-2.5 py-1 font-medium text-green-700 dark:bg-green-950 dark:text-green-300">
                      {validCount} ready
                    </span>
                    {errorCount > 0 && (
                      <span className="rounded-full bg-red-50 px-2.5 py-1 font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
                        {errorCount} with errors
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {fileName} — showing first 8 rows
                </p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-gray-200 text-left text-gray-500 dark:border-gray-800 dark:text-gray-400">
                        <th className="pb-2 pr-3 font-medium">Row</th>
                        <th className="pb-2 pr-3 font-medium">Adm. No</th>
                        <th className="pb-2 pr-3 font-medium">Name</th>
                        <th className="pb-2 pr-3 font-medium">Class</th>
                        <th className="pb-2 pr-3 font-medium">Sec.</th>
                        <th className="pb-2 font-medium">Issue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {parsed.slice(0, 8).map((p) => (
                        <tr key={p.rowIndex}>
                          <td className="py-2 pr-3 text-gray-400">{p.rowIndex}</td>
                          <td className="py-2 pr-3 text-gray-700 dark:text-gray-300">{p.row.admission_number || '—'}</td>
                          <td className="py-2 pr-3 text-gray-700 dark:text-gray-300">{p.row.name || '—'}</td>
                          <td className="py-2 pr-3 text-gray-700 dark:text-gray-300">{p.row.class || '—'}</td>
                          <td className="py-2 pr-3 text-gray-700 dark:text-gray-300">{p.row.section || '—'}</td>
                          <td className="py-2">
                            {p.errors.length === 0 ? (
                              <span className="text-green-600 dark:text-green-400">OK</span>
                            ) : (
                              <span className="text-red-600 dark:text-red-400">{p.errors.join('; ')}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button
                  onClick={handleImport}
                  disabled={importing || validCount === 0}
                  className="btn-primary mt-4 w-full"
                >
                  {importing ? 'Importing...' : `Import ${validCount} Student${validCount === 1 ? '' : 's'}`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
