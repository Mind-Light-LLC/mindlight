import { ChangeEvent, useEffect, useRef, useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import api from '@api/client';
import googleWorkspace from '@api/domains/googleWorkspace';
import { isTrustedAppMessageOrigin } from '@lib/googleOAuthOrigins';
import {
  autoMapHeaders,
  CsvRow,
  DataSource,
  getErrorMessage,
  GoogleSheetFile,
  ImportMode,
} from './shared';
import { buildVolunteerRows } from './volunteerImportRows';

interface UseVolunteerImportModalControllerParams {
  isOpen: boolean;
  nonprofitId: string;
  onClose: () => void;
  onImportComplete?: () => void;
}

interface GoogleConnection {
  connected: boolean;
  google_email?: string | null;
}

interface GoogleFilesResponse {
  files?: GoogleSheetFile[];
}

interface GoogleSheetResponse {
  headers?: string[];
  data?: CsvRow[];
}

export function useVolunteerImportModalController({
  isOpen,
  nonprofitId,
  onClose,
  onImportComplete,
}: UseVolunteerImportModalControllerParams) {
  const [importMode, setImportMode] = useState<ImportMode>('csv');
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [data, setData] = useState<CsvRow[] | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ count: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<DataSource>('file');
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleFiles, setGoogleFiles] = useState<GoogleSheetFile[]>([]);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [selectedSheet, setSelectedSheet] = useState<GoogleSheetFile | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen || !nonprofitId) return;
    void googleWorkspace.checkGoogleConnection(nonprofitId).then((conn: GoogleConnection) => {
      setGoogleConnected(conn.connected);
      if (conn.connected) setGoogleEmail(conn.google_email ?? null);
    });
  }, [isOpen, nonprofitId]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedAppMessageOrigin(event.origin, window.location.origin)) return;
      const message = event.data as {
        type?: string;
        google_email?: string | null;
        email?: string | null;
      };
      if (message.type !== 'google-auth-success') return;
      setGoogleConnected(true);
      setGoogleEmail(message.google_email ?? message.email ?? null);
      setGoogleLoading(false);
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const reset = () => {
    setFile(null);
    setData(null);
    setHeaders([]);
    setMapping({});
    setResult(null);
    setError(null);
    setParsing(false);
    setImporting(false);
    setSelectedSheet(null);
    setDataSource('file');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) return;

    const ext = selectedFile.name.split('.').pop()?.toLowerCase();
    setFile(selectedFile);
    setError(null);

    if (ext === 'csv') {
      parseCSV(selectedFile);
    } else if (ext === 'xlsx' || ext === 'xls') {
      void parseXLSX(selectedFile);
    } else {
      setError('Unsupported file type. Please upload a .csv, .xlsx, or .xls file.');
    }
  };

  const parseCSV = (selectedFile: File) => {
    setParsing(true);
    Papa.parse<CsvRow>(selectedFile, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        setParsing(false);
        if (results.data?.length > 0) {
          const parsedHeaders = Object.keys(results.data[0] ?? {});
          setHeaders(parsedHeaders);
          setData(results.data);
          setMapping(autoMapHeaders(parsedHeaders));
        } else {
          setError('No data found in the CSV file.');
        }
      },
      error: (err) => {
        setParsing(false);
        setError(`Failed to parse CSV: ${err.message}`);
      },
    });
  };

  const parseXLSX = async (selectedFile: File) => {
    setParsing(true);
    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
      const jsonData = sheet ? XLSX.utils.sheet_to_json<CsvRow>(sheet, { defval: '' }) : [];

      if (jsonData.length > 0) {
        const parsedHeaders = Object.keys(jsonData[0] ?? {});
        setHeaders(parsedHeaders);
        setData(jsonData);
        setMapping(autoMapHeaders(parsedHeaders));
      } else {
        setError('No data found in the spreadsheet.');
      }
    } catch (err) {
      setError(`Failed to parse XLSX: ${getErrorMessage(err)}`);
    } finally {
      setParsing(false);
    }
  };

  const handleConnectGoogle = async () => {
    try {
      setGoogleLoading(true);
      const authUrl = await googleWorkspace.getGoogleAuthUrl(nonprofitId, window.location.pathname);
      window.open(authUrl, 'google-auth', 'width=500,height=600,left=200,top=100');
    } catch (err) {
      setError(`Failed to start Google connection: ${getErrorMessage(err)}`);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleBrowseGoogleFiles = async () => {
    try {
      setGoogleLoading(true);
      setError(null);
      const response = (await googleWorkspace.listGoogleFiles(
        nonprofitId,
        'spreadsheets',
      )) as GoogleFilesResponse;
      setGoogleFiles(response.files ?? []);
    } catch (err) {
      setError(`Failed to load spreadsheets: ${getErrorMessage(err)}`);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSelectGoogleSheet = async (sheetFile: GoogleSheetFile) => {
    try {
      setGoogleLoading(true);
      setSelectedSheet(sheetFile);
      const response = (await googleWorkspace.readGoogleSheet(
        nonprofitId,
        sheetFile.id,
      )) as GoogleSheetResponse;
      const rows = response.data ?? [];
      const parsedHeaders = response.headers ?? Object.keys(rows[0] ?? {});
      if (rows.length > 0) {
        setHeaders(parsedHeaders);
        setData(rows);
        setMapping(autoMapHeaders(parsedHeaders));
        setDataSource('google_sheets');
      } else {
        setError('No data found in this spreadsheet.');
      }
    } catch (err) {
      setError(`Failed to read sheet: ${getErrorMessage(err)}`);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleImport = async () => {
    if (!data || !mapping.first_name) {
      setError("Please map the 'First Name' field at minimum.");
      return;
    }

    setImporting(true);
    setError(null);

    try {
      const volunteers = buildVolunteerRows(data, mapping, nonprofitId, dataSource, file);
      if (volunteers.length === 0) {
        throw new Error('No valid records found. Make sure at least first name is mapped.');
      }

      const { error: upsertError } = await api.supabase
        .from('volunteer_people')
        .upsert(volunteers, { onConflict: 'nonprofit_id,email', ignoreDuplicates: false });

      if (upsertError) throw upsertError;

      setResult({ count: volunteers.length });
      onImportComplete?.();
    } catch (err) {
      console.error('Volunteer import error:', err);
      setError(getErrorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  return {
    clearError: () => setError(null),
    data,
    dataSource,
    error,
    file,
    fileInputRef,
    googleConnected,
    googleEmail,
    googleFiles,
    googleLoading,
    handleBrowseGoogleFiles,
    handleClose,
    handleConnectGoogle,
    handleFileSelect,
    handleImport,
    handleMappingChange: (key: string, value: string) =>
      setMapping((current) => ({ ...current, [key]: value })),
    handleSelectGoogleSheet,
    headers,
    importMode,
    importing,
    mapping,
    parsing,
    reset,
    result,
    selectedSheet,
    setImportMode,
  };
}
