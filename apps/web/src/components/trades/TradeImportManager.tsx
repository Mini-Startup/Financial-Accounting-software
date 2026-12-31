'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { UniversalFileUploader } from '../ui/UniversalFileUploader';
import { notify } from '../../utils/toastNotify';
import { ArrowLeft, RefreshCw, FileSpreadsheet, AlertCircle, CheckCircle, AlertTriangle, UploadCloud } from 'lucide-react';
import {
  parseTradeFile,
  parseTradesWithDynamicTemplate,
  parseElecFnoTradeFile,
  validateTradeImportFile,
  type FileValidationResult,
  type ElecFnoParsedTrade,
} from '../../lib/tradeParser';
import {
  detectFileTemplate,
  fetchFileImportTemplates,
  DEFAULT_TRADE_TEMPLATES,
  type FileImportTemplateOption,
} from '../../lib/tradeParser/templateDetector';
import * as XLSX from 'xlsx';
import { FormModal } from '../accounts/FormModal';
import { ScriptFormModal } from '../scripts/ScriptFormModal';
import { ExchangeFormModal } from '../exchanges/ExchangeFormModal';
import { CurrencyFormModal } from '../currencies/CurrencyFormModal';
import { useTradeImport } from './TradeImportContext';
import { generateElecFnoSecurityName, cleanScriptFullName } from './tradeImportHelpers';
import { ImportFilterBar, StatusFilterType } from './ImportFilterBar';
import { ElecPreviewTable } from './ElecPreviewTable';
import { NormalPreviewTable } from './NormalPreviewTable';
import { ImportResultPanel } from './ImportResultPanel';
import { UniversalDropdown } from '../ui/UniversalDropdown';
import { apiFetch } from '../../utils/apiClient';
import './trades-import.css';

export function TradeImportManager({ onBack, initialFile }: { onBack?: () => void; initialFile?: File | null }) {
  const router = useRouter();
  const reuploadInputRef = useRef<HTMLInputElement>(null);
  const {
    step,
    setStep,
    isProcessing,
    setIsProcessing,
    fileName,
    setFileName,
    parsedTrades,
    setParsedTrades,
    normalizedRows,
    setNormalizedRows,
    previewRows,
    setPreviewRows,
    importResult,
    setImportResult,
    selectedExchangeId,
    setSelectedExchangeId,
    selectedBrokerId,
    setSelectedBrokerId,
    selectedImportType,
    setSelectedImportType,
    selectedTemplateCode,
    setSelectedTemplateCode,
    detectedTemplate,
    setDetectedTemplate,
    elecFnoPreviewRows,
    setElecFnoPreviewRows,
    resetImportState,
  } = useTradeImport();

  const [tradeTemplates, setTradeTemplates] = useState<FileImportTemplateOption[]>(DEFAULT_TRADE_TEMPLATES);
  const isElecFnoImport = selectedTemplateCode === 'ELEC_FNO_TRADE' || selectedTemplateCode === 'ELEC_TRADE' || selectedImportType === 'elec_fno_trade';

  // Load trade templates on mount
  useEffect(() => {
    fetchFileImportTemplates('TRADE').then((data) => {
      if (data && data.length > 0) setTradeTemplates(data);
    });
  }, []);

  const [clients, setClients] = useState<any[]>([]);
  const [exchanges, setExchanges] = useState<any[]>([]);
  const [brokers, setBrokers] = useState<any[]>([]);
  const [scripts, setScripts] = useState<any[]>([]);
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [brokerages, setBrokerages] = useState<any[]>([]);
  const [isLoadingBrokers, setIsLoadingBrokers] = useState(true);
  const [isValidatingMasterData, setIsValidatingMasterData] = useState(false);

  const [showBrokerModal, setShowBrokerModal] = useState(false);
  const [showExchangeModal, setShowExchangeModal] = useState(false);
  const [exchangeModalInitialData, setExchangeModalInitialData] = useState<any>(null);
  const [showCurrencyModal, setShowCurrencyModal] = useState(false);
  const [currencyModalInitialData, setCurrencyModalInitialData] = useState<any>(null);
  const [lotOverrideSummary, setLotOverrideSummary] = useState<{
    total: number;
    byScript: Record<string, { count: number; scriptLot: number }>;
  }>({ total: 0, byScript: {} });

  const [elecFnoCurrentPage, setElecFnoCurrentPage] = useState(1);
  const [elecFnoPageSize, setElecFnoPageSize] = useState(50);
  const [elecFnoDebugSample, setElecFnoDebugSample] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchColumn, setSearchColumn] = useState<string>('clientCode');
  const [exactMatch, setExactMatch] = useState(false);
  const [showValidOnly, setShowValidOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilterType>('ALL');

  const previewRowsRef = useRef<any[]>([]);
  useEffect(() => {
    previewRowsRef.current = previewRows;
  }, [previewRows]);

  useEffect(() => {
    if (step === 'RESULT') {
      resetImportState();
    }
  }, [step, resetImportState]);

  const [showClientModal, setShowClientModal] = useState(false);
  const [clientModalInitialData, setClientModalInitialData] = useState<any>(null);
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [scriptModalInitialData, setScriptModalInitialData] = useState<any>(null);
  const [fileValidationError, setFileValidationError] = useState<FileValidationResult | null>(null);

  const handleClearFile = () => {
    setFileValidationError(null);
    resetImportState();
  };

  // Automatically start parsing if an initial file was dragged & dropped from the page
  useEffect(() => {
    if (initialFile && step === 'UPLOAD') {
      processFile(initialFile);
    }
  }, [initialFile]);

  const inputRef = useRef<HTMLInputElement>(null);

  // Load exchanges, brokers, clients, scripts, currencies on mount concurrently
  useEffect(() => {
    let isMounted = true;
    const fetchInitialData = async () => {
      try {
        // Fast-path for brokers: fire immediately
        apiFetch('/account-masters?group=Sundry Creditors&limit=500')
          .then(async (res) => {
            if (res.ok && isMounted) {
              const payload = await res.json();
              const brData = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
              if (Array.isArray(brData)) {
                setBrokers(brData);
                if (brData.length > 0) {
                  setSelectedBrokerId((prev) => prev || brData[0].id);
                }
              }
            }
          })
          .catch((err) => console.error('Failed to fetch brokers:', err))
          .finally(() => {
            if (isMounted) setIsLoadingBrokers(false);
          });

        // Parallel fetch for remaining master data
        const [exRes, clRes, scRes, curRes, brkRes] = await Promise.all([
          apiFetch('/exchanges?limit=500'),
          apiFetch('/account-masters?group=Sundry Debtors&limit=500'),
          apiFetch('/scripts?limit=500'),
          apiFetch('/currencies?limit=500'),
          apiFetch('/brokerages?limit=500'),
        ]);

        if (!isMounted) return;

        const unwrap = (p: any) => (Array.isArray(p) ? p : Array.isArray(p?.data) ? p.data : []);
        if (exRes.ok) {
          const exData = unwrap(await exRes.json());
          setExchanges(exData);
          if (exData.length > 0) {
            setSelectedExchangeId((prev) => prev || exData[0].id);
          }
        }

        if (clRes.ok) {
          setClients(unwrap(await clRes.json()));
        }

        if (scRes.ok) {
          setScripts(unwrap(await scRes.json()));
        }

        if (curRes.ok) {
          setCurrencies(unwrap(await curRes.json()));
        }

        if (brkRes.ok) {
          setBrokerages(unwrap(await brkRes.json()));
        }
      } catch (err) {
        console.error('Failed to fetch initial data:', err);
      }
    };
    fetchInitialData();
    return () => {
      isMounted = false;
    };
  }, [setSelectedBrokerId, setSelectedExchangeId]);

  const fetchExchanges = async () => {
    try {
      const exRes = await apiFetch('/exchanges?limit=500');
      if (exRes.ok) {
        const exPayload = await exRes.json();
        setExchanges(Array.isArray(exPayload) ? exPayload : Array.isArray(exPayload?.data) ? exPayload.data : []);
      }
    } catch (err) {
      console.error('Failed to fetch exchanges:', err);
    }
  };

  const fetchScripts = async () => {
    try {
      const scRes = await apiFetch('/scripts?limit=500');
      if (scRes.ok) {
        const scPayload = await scRes.json();
        setScripts(Array.isArray(scPayload) ? scPayload : Array.isArray(scPayload?.data) ? scPayload.data : []);
      }
    } catch (err) {
      console.error('Failed to fetch scripts:', err);
    }
  };

  const fetchBrokers = async () => {
    try {
      setIsLoadingBrokers(true);
      const brRes = await apiFetch('/account-masters?group=Sundry Creditors&limit=500');
      if (brRes.ok) {
        const brPayload = await brRes.json();
        const brData = Array.isArray(brPayload) ? brPayload : Array.isArray(brPayload?.data) ? brPayload.data : [];
        setBrokers(brData);
        if (brData.length > 0) {
          const latest = brData[brData.length - 1];
          setSelectedBrokerId(latest.id);
        }
      }
    } catch (err) {
      console.error('Failed to fetch brokers:', err);
    } finally {
      setIsLoadingBrokers(false);
    }
  };

  const fetchClients = async () => {
    try {
      const clRes = await apiFetch('/account-masters?group=Sundry Debtors&limit=500');
      if (clRes.ok) {
        const clPayload = await clRes.json();
        const clData = Array.isArray(clPayload) ? clPayload : Array.isArray(clPayload?.data) ? clPayload.data : [];
        setClients(clData);
      }
    } catch (err) {
      console.error('Failed to fetch clients:', err);
    }
  };

  const fetchCurrencies = async () => {
    try {
      const curRes = await apiFetch('/currencies?limit=500');
      if (curRes.ok) {
        const curPayload = await curRes.json();
        const curData = Array.isArray(curPayload) ? curPayload : Array.isArray(curPayload?.data) ? curPayload.data : [];
        setCurrencies(curData);
      }
    } catch (err) {
      console.error('Failed to fetch currencies:', err);
    }
  };

  const handleRevalidateAll = async () => {
    setIsValidatingMasterData(true);
    try {
      const [exRes, brRes, clRes, scRes, curRes, brkRes] = await Promise.all([
        apiFetch('/exchanges?limit=500'),
        apiFetch('/account-masters?group=Sundry Creditors&limit=500'),
        apiFetch('/account-masters?group=Sundry Debtors&limit=500'),
        apiFetch('/scripts?limit=500'),
        apiFetch('/currencies?limit=500'),
        apiFetch('/brokerages?limit=500'),
      ]);

      const unwrap = (p: any) => (Array.isArray(p) ? p : Array.isArray(p?.data) ? p.data : []);
      if (exRes.ok) setExchanges(unwrap(await exRes.json()));
      if (brRes.ok) setBrokers(unwrap(await brRes.json()));
      if (clRes.ok) setClients(unwrap(await clRes.json()));
      if (scRes.ok) setScripts(unwrap(await scRes.json()));
      if (curRes.ok) setCurrencies(unwrap(await curRes.json()));
      if (brkRes.ok) setBrokerages(unwrap(await brkRes.json()));

      if (!isElecFnoImport) {
        handleRevalidate();
      }
      notify.success('Validation Updated', { description: 'Database validation checks updated.' });
    } catch (err) {
      console.error('Failed to revalidate master data:', err);
      notify.error('Validation Check Failed', { description: 'Failed to rerun checks.' });
    } finally {
      setIsValidatingMasterData(false);
    }
  };

  const handleExchangeDoubleClick = (exchangeCode: string) => {
    setExchangeModalInitialData({
      code: exchangeCode.toUpperCase(),
      name: exchangeCode,
    });
    setShowExchangeModal(true);
  };

  const handleCurrencyDoubleClick = (currencyCode: string) => {
    setCurrencyModalInitialData({
      code: (currencyCode || 'USD').toUpperCase(),
      name: (currencyCode || 'USD').toUpperCase(),
    });
    setShowCurrencyModal(true);
  };

  const handleElecFnoScriptDoubleClick = (
    tickCode: string,
    securityName: string,
    marketCode: string,
    marketLot?: any,
    currencyCode?: string
  ) => {
    const foundExchange = exchanges.find(
      (ex) => ex.code.toUpperCase() === (marketCode || '').toUpperCase()
    );
    const foundCurrency = currencies.find(
      (c) => c.code.toUpperCase() === (currencyCode || 'USD').toUpperCase()
    );

    const cleanedFullName = cleanScriptFullName(securityName || tickCode);
    const parsedLot = marketLot ? parseFloat(String(marketLot)) : 1;

    setScriptModalInitialData({
      shortName: tickCode.toUpperCase(),
      fullName: cleanedFullName,
      lotSize: parsedLot > 0 ? parsedLot : 1,
      exchangeId: foundExchange ? foundExchange.id : '',
      currencyId: foundCurrency ? foundCurrency.id : '',
      targetExchangeCode: marketCode || '',
      targetCurrencyCode: currencyCode || 'USD',
    });
    setShowScriptModal(true);
  };

  const getElecFnoRowValidation = useCallback((row: ElecFnoParsedTrade) => {
    const errors: string[] = [];
    const client = clients.find((c) => c.code.toUpperCase() === row.clientCode.toUpperCase());
    const script = scripts.find((s) => s.shortName.toUpperCase() === row.tickCode.toUpperCase());

    const resolvedExchange =
      (script?.exchangeId ? exchanges.find((e) => e.id === script.exchangeId) : null) ||
      (script?.exchange ? script.exchange : null) ||
      (script?.scriptExchangeMappings?.[0]?.exchange ? script.scriptExchangeMappings[0].exchange : null) ||
      exchanges.find((e) => e.code.toUpperCase() === row.marketCode.toUpperCase());

    const currencyCode = row.currencyCode || 'USD';
    const currency = currencies.find((c) => c.code.toUpperCase() === currencyCode.toUpperCase());

    if (!client) {
      errors.push(`Client '${row.clientCode}' not found`);
    }
    if (!resolvedExchange) {
      errors.push(`Exchange '${row.marketCode}' not found`);
    }
    if (!script) {
      errors.push(`Script with short name '${row.tickCode}' not found`);
    } else if (
      !( ['IU', 'DINR_F'].includes(script.shortName.toUpperCase()) && Number(script.lotSize) > 0 ) &&
      row.marketLot !== undefined &&
      row.marketLot !== null &&
      String(row.marketLot).trim() !== ''
    ) {
      const incomingLot = parseFloat(String(row.marketLot));
      const scriptLot = Number(script.lotSize) || 1;
      if (!isNaN(incomingLot) && incomingLot > 0 && Math.abs(incomingLot - scriptLot) > 0.0001) {
        errors.push(`Market Lot mismatch: File (${incomingLot}) ≠ Script Lot Size (${scriptLot})`);
      }
    }
    if (!currency) {
      errors.push(`Currency '${currencyCode}' not found in master database`);
    }

    return {
      isValid: errors.length === 0,
      errors,
      resolvedClientId: client?.id,
      resolvedScriptId: script?.id,
      resolvedExchangeId: resolvedExchange?.id,
      resolvedCurrencyId: currency?.id,
      dealerCode: client?.dealerCode || '-',
    };
  }, [clients, scripts, exchanges, currencies]);

  const processFile = (file: File) => {
    setFileName(file.name);
    setIsProcessing(true);

    const lowerName = file.name.toLowerCase();
    const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');
    const isCsv = lowerName.endsWith('.csv') || lowerName.endsWith('.txt');

    if (!isExcel && !isCsv) {
      notify.error('Unsupported File Format', { description: 'Please upload an Excel (.xlsx, .xls) or CSV (.csv, .txt) file.' });
      setIsProcessing(false);
      return;
    }

    if (isExcel) {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const buffer = e.target?.result as ArrayBuffer;
          const workbook = XLSX.read(buffer, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[firstSheetName];
          const csvContent = XLSX.utils.sheet_to_csv(sheet);
          await handleFileRead(csvContent, file.name);
        } catch (err: any) {
          notify.error('File Parsing Failed', { description: 'Failed to parse Excel file: ' + (err.message || 'Invalid format') });
          setIsProcessing(false);
        }
      };
      reader.onerror = () => {
        notify.error('File Read Error', { description: 'Failed to read Excel file.' });
        setIsProcessing(false);
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const content = e.target?.result as string;
        if (content) {
          await handleFileRead(content, file.name);
        }
      };
      reader.onerror = () => {
        notify.error('File Read Error', { description: 'Failed to read the file.' });
        setIsProcessing(false);
      };
      reader.readAsText(file);
    }
  };

  const handleFileRead = async (content: string, name: string) => {
    setIsProcessing(true);
    setFileName(name);
    setFileValidationError(null);

    // ── Auto-Detect Template if in AUTO mode ──
    let activeTemplate = tradeTemplates.find((t) => t.code === selectedTemplateCode);
    let activeCode = selectedTemplateCode;
    if (selectedTemplateCode === 'AUTO') {
      const matched = detectFileTemplate(content, tradeTemplates);
      if (matched) {
        activeTemplate = matched;
        activeCode = matched.code;
        setSelectedTemplateCode(matched.code);
        setDetectedTemplate(matched);
        if (matched.code === 'ELEC_FNO_TRADE' || matched.code === 'ELEC_TRADE') {
          setSelectedImportType('elec_fno_trade');
        }
        notify.info('Template Auto-Detected', {
          description: `Using template: ${matched.name}`,
        });
      } else {
        activeTemplate = tradeTemplates[0];
        activeCode = tradeTemplates[0]?.code || 'ELEC_FNO_TRADE';
        setSelectedTemplateCode(activeCode);
      }
    }

    // ── Pre-Parse File Validation Layer ──
    const validation = validateTradeImportFile(content, activeTemplate);
    if (!validation.isValid) {
      setFileValidationError(validation);
      notify.error(validation.isCrossFileMismatch ? 'Wrong File Uploaded' : 'Invalid Trade File Format', {
        description: validation.errors[0] || 'File format does not match Trade file schema.',
        duration: 8000,
      });
      setIsProcessing(false);
      return;
    }

    try {
      const isDynamicTrade = Boolean(activeTemplate) || activeCode === 'ELEC_FNO_TRADE' || activeCode === 'ELEC_TRADE' || isElecFnoImport;
      if (isDynamicTrade) {
        const tradeResult = parseTradesWithDynamicTemplate(content, activeTemplate);
        if (tradeResult.trades.length === 0) {
          throw new Error('No valid trade rows found in the file.');
        }
        const FORCE_SCRIPT_LOT_CODES = new Set(['IU', 'DINR_F']);
        const byScript: Record<string, { count: number; scriptLot: number }> = {};
        let overwrittenTotal = 0;

        const deselectedTrades = tradeResult.trades.map((t) => {
          const code = (t.tickCode || '').trim().toUpperCase();
          if (FORCE_SCRIPT_LOT_CODES.has(code)) {
            const matchedScript = scripts.find((s) => s.shortName.toUpperCase() === code);
            const scriptLot = Number(matchedScript?.lotSize);
            if (matchedScript && scriptLot > 0) {
              const incomingLot = parseFloat(String(t.marketLot ?? ''));
              if (isNaN(incomingLot) || Math.abs(incomingLot - scriptLot) > 0.0001) {
                overwrittenTotal++;
                if (!byScript[code]) byScript[code] = { count: 0, scriptLot };
                byScript[code].count++;
              }
              return { ...t, marketLot: String(scriptLot), selected: false };
            }
          }
          return { ...t, selected: false };
        });
        setLotOverrideSummary({ total: overwrittenTotal, byScript });
        setElecFnoPreviewRows(deselectedTrades);
        setElecFnoDebugSample(tradeResult.debugSampleCsv || '');
        setElecFnoCurrentPage(1);
        setStep('PREVIEW');
        const skipMsg = tradeResult.skippedOptionsCount ? ` (${tradeResult.skippedOptionsCount.toLocaleString()} Options trades excluded)` : '';
        notify.success('Trades Parsed', { description: `Successfully parsed ${tradeResult.trades.length.toLocaleString()} Futures trades.${skipMsg}` });

        setIsValidatingMasterData(true);
        setTimeout(async () => {
          await handleRevalidateAll();
        }, 100);

        if (tradeResult.debugSampleCsv) {
          try {
            apiFetch('/trade-import/save-debug-sample', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ fileName: name, csvContent: tradeResult.debugSampleCsv }),
            });
          } catch (e) {
            console.error('Failed to save debug sample to backend', e);
          }
        }

        setIsProcessing(false);
        return;
      }

      const parseResult = parseTradeFile(content);
      if (parseResult.trades.length === 0) {
        throw new Error('No valid trade rows found in the file structure.');
      }
      setParsedTrades(parseResult.trades);

      const instantPreview = parseResult.trades.map((t) => ({
        tradeNumber: t.tradeNo,
        clientCode: t.clientCode,
        scriptCode: t.fullScript || t.script,
        scriptShortName: t.script,
        scriptFullName: t.fullScript,
        exchange: '',
        buySell: t.type,
        quantity: t.qty,
        rate: t.rate,
        tradeDate: t.tradeTime,
        status: 'Validating' as const,
        errors: [] as string[],
        terminal: t.terminal,
        expiry: t.expiry,
        orderId: t.orderId,
        exchangeTime: t.exchangeTime,
        uniqueTradeId: t.uniqueTradeId,
        orderTime: t.orderTime,
        instrumentType: t.instrumentType,
        selected: false,
      }));

      setPreviewRows(instantPreview);
      setNormalizedRows(instantPreview);
      setStep('PREVIEW');
      notify.success('Trades Parsed', { description: `Parsed ${parseResult.trades.length} rows. Validating against database…` });

      const previewRes = await apiFetch('/trade-import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: parseResult.trades }),
      });

      if (!previewRes.ok) {
        const err = await previewRes.json();
        throw new Error(err.message || 'Failed to validate preview rows');
      }

      const previewData = await previewRes.json();
      const deselectedPreview = previewData.map((r: any) => ({ ...r, selected: false }));
      setPreviewRows(deselectedPreview);
      setNormalizedRows(deselectedPreview);
      notify.success('Validation Complete', { description: 'All trade records checked against master data.' });
    } catch (err: any) {
      notify.error('Upload Error', { description: err.message || 'Error uploading file' });
      if (step === 'UPLOAD') {
        setFileName('');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRevalidate = async () => {
    if (previewRows.length === 0) return;
    setIsProcessing(true);
    try {
      const parsed = previewRows.map((r) => ({
        tradeNo: r.tradeNumber,
        clientCode: r.clientCode,
        script: r.scriptShortName,
        fullScript: r.scriptFullName || r.scriptShortName,
        expiry: r.expiry || '',
        terminal: r.terminal || '',
        type: r.buySell,
        qty: Number(r.quantity),
        rate: Number(r.rate),
        tradeTime: r.tradeDate,
        orderId: r.orderId || '',
        uniqueTradeId: r.uniqueTradeId || '',
        exchangeTime: r.exchangeTime || '',
        orderTime: r.orderTime || '',
        instrumentType: r.instrumentType || '',
      }));

      const previewRes = await apiFetch('/trade-import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: parsed }),
      });

      if (!previewRes.ok) {
        const err = await previewRes.json();
        throw new Error(err.message || 'Failed to re-validate rows');
      }

      const previewData = await previewRes.json();
      setPreviewRows((prev) => {
        const selectionMap = new Map(prev.map((r) => [r.uniqueTradeId || r.tradeNumber, r.selected]));
        return previewData.map((r: any) => ({
          ...r,
          selected: selectionMap.get(r.uniqueTradeId || r.tradeNumber) || false,
        }));
      });
      setNormalizedRows((prev) => {
        const selectionMap = new Map(prev.map((r) => [r.uniqueTradeId || r.tradeNumber, r.selected]));
        return previewData.map((r: any) => ({
          ...r,
          selected: selectionMap.get(r.uniqueTradeId || r.tradeNumber) || false,
        }));
      });
      notify.success('Validation Updated', { description: 'Validation updated with latest database records.' });
    } catch (err: any) {
      notify.error('Re-validation Failed', { description: err.message || 'Error re-validating trades' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmImport = async () => {
    setIsProcessing(true);
    try {
      const validRowsToImport = normalizedRows.filter((r) => r.selected === true && r.status === 'Valid');
      if (validRowsToImport.length === 0) {
        notify.error('Selection Required', { description: 'No selected valid trades found to import. Please select at least one trade.' });
        setIsProcessing(false);
        return;
      }

      const res = await apiFetch('/trade-import/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: validRowsToImport,
          brokerId: selectedBrokerId,
          exchangeId: selectedExchangeId,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to confirm import');
      }

      const result = await res.json();
      setImportResult(result);
      setStep('RESULT');
      notify.success('Import Completed', { description: `Successfully created ${result.importedCount} trades.` });
    } catch (err: any) {
      notify.error('Import Failed', { description: err.message || 'Error confirming import' });
    } finally {
      setIsProcessing(false);
    }
  };

  const [importProgress, setImportProgress] = useState<{
    current: number;
    total: number;
    percentage: number;
    phase: string;
  } | null>(null);

  const handleConfirmElecFnoImport = async () => {
    setIsProcessing(true);
    setImportProgress({
      current: 0,
      total: 0,
      percentage: 0,
      phase: 'Preparing trade records for bulk insertion...',
    });

    try {
      const activeElecFnoRows = elecFnoPreviewRows.filter((r) => !r.typeCode.toUpperCase().includes('X'));
      // Only import rows that are selected and pass validation
      const validActiveRows = activeElecFnoRows.filter(
        (r) => r.selected === true && getElecFnoRowValidation(r).isValid
      );

      if (validActiveRows.length === 0) {
        notify.error('Selection Required', { description: 'No selected valid trades found to import. Please select at least one trade.' });
        setIsProcessing(false);
        setImportProgress(null);
        return;
      }

      const formattedRows = validActiveRows.map((r, idx) => {
        const val = getElecFnoRowValidation(r);
        const scriptObj = scripts.find(
          (s) => s.shortName.toUpperCase() === (r.tickCode || '').toUpperCase()
        );
        const generatedSecName = generateElecFnoSecurityName(r, scriptObj);

        return {
          tradeNumber: `TRD-${Date.now()}-${idx + 1}`,
          clientCode: r.clientCode,
          scriptCode: r.tickCode,
          scriptShortName: r.tickCode,
          scriptFullName: scriptObj?.fullName || r.securityName || r.tickCode,
          exchange: r.marketCode,
          buySell: (r.buySellFlag || '').toUpperCase().includes('BUY') ? 'BUY' : 'SELL',
          quantity: parseFloat(r.qty) || 0,
          rate: parseFloat(r.price) || 0,
          tradeDate: r.tradeDate,
          status: 'Valid',
          errors: [],
          resolvedAccountId: val.resolvedClientId,
          resolvedScriptId: val.resolvedScriptId,
          resolvedExchangeId: val.resolvedExchangeId,
          terminal: selectedTemplateCode && selectedTemplateCode !== 'AUTO' ? selectedTemplateCode : detectedTemplate?.code || 'ELEC_FNO_TRADE',
          expiry: r.expiryDate,
          orderId: r.exchOrderId,

          dealerCode: val.dealerCode,
          currencyCode: r.currencyCode,
          securityName: generatedSecName || r.securityName,
          delMonth: r.delMonth,
          marketLot: parseFloat(r.marketLot) || null,
          callPut: r.callPut,
          strikePrice: parseFloat(r.strikePrice) || null,
          bloombergCode: r.bloombergCode,
          mktValue: parseFloat(r.mktValue) || null,
          clnCommission: parseFloat(r.clnCommission) || null,
          clnExCharges: parseFloat(r.clnExCharges) || null,
          clnCharges1: parseFloat(r.clnCharges1) || null,
          clnCharges2: parseFloat(r.clnCharges2) || null,
          vat: parseFloat(r.vat) || null,
          substituteClientCode: r.substituteClientCode,
          remarks: r.substituteClientCode ? `Imported via ${r.substituteClientCode}` : 'Imported via Trade_FnO wizard',
        };
      });

      const totalRows = formattedRows.length;
      const CHUNK_SIZE = 500;
      let totalImported = 0;

      for (let i = 0; i < totalRows; i += CHUNK_SIZE) {
        const chunk = formattedRows.slice(i, i + CHUNK_SIZE);
        const pct = Math.round((totalImported / totalRows) * 100);

        setImportProgress({
          current: totalImported,
          total: totalRows,
          percentage: pct,
          phase: `Inserting trades into database (${totalImported.toLocaleString()} / ${totalRows.toLocaleString()})...`,
        });

        const res = await apiFetch('/trade-import/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rows: chunk,
            brokerId: selectedBrokerId,
            exchangeId: selectedExchangeId || undefined,
          }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.message || 'Failed to confirm trade import batch');
        }

        const result = await res.json();
        totalImported += result.importedCount || chunk.length;
      }

      setImportProgress({
        current: totalRows,
        total: totalRows,
        percentage: 100,
        phase: 'Finalizing database transactions...',
      });

      setImportResult({ importedCount: totalImported, failedCount: 0 });
      setStep('RESULT');
      notify.success('Import Complete', { description: `Successfully saved ${totalImported.toLocaleString()} trades. Redirecting to trades...` });
      setTimeout(() => {
        router.push('/trades');
        router.refresh();
      }, 500);
    } catch (err: any) {
      notify.error('Import Failed', { description: err.message || 'Error confirming trade import' });
    } finally {
      setIsProcessing(false);
      setImportProgress(null);
    }
  };

  const handleReset = () => {
    setStep('UPLOAD');
    setFileName('');
    setParsedTrades([]);
    setNormalizedRows([]);
    setPreviewRows([]);
    setElecFnoPreviewRows([]);
    setElecFnoCurrentPage(1);
    setImportResult(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleClientDoubleClick = (clientCode: string) => {
    setClientModalInitialData({
      code: clientCode,
      name: clientCode,
    });
    setShowClientModal(true);
  };

  const futureRows = previewRows.filter((r) => r.instrumentType?.toUpperCase().startsWith('FUT'));
  const optionRows = previewRows.filter((r) => !r.instrumentType?.toUpperCase().startsWith('FUT'));
  const validRowsCount = previewRows.filter((r) => r.status === 'Valid').length;
  const validFuturesCount = futureRows.filter((r) => r.status === 'Valid').length;
  const invalidFuturesCount = futureRows.filter((r) => r.status === 'Invalid').length;
  const isValidating = previewRows.some((r) => r.status === 'Validating');

  const activeElecFnoRows = useMemo(() => {
    return elecFnoPreviewRows.filter((r) => !r.typeCode?.toUpperCase().includes('X'));
  }, [elecFnoPreviewRows]);

  const validElecFnoRowsCount = useMemo(() => {
    return activeElecFnoRows.filter((r) => getElecFnoRowValidation(r).isValid).length;
  }, [activeElecFnoRows, getElecFnoRowValidation]);

  const selectedValidElecFnoCount = useMemo(() => {
    return activeElecFnoRows.filter((r) => r.selected !== false && getElecFnoRowValidation(r).isValid).length;
  }, [activeElecFnoRows, getElecFnoRowValidation]);

  const invalidElecFnoRowsCount = activeElecFnoRows.length - validElecFnoRowsCount;

  return (
    <div className="p-2 md:p-4 max-w-full mx-auto space-y-5">
      {/* Action Bar for Preview Step: Compact Control Bar with File Pill, Inline Change File, Broker Switcher, and Actions */}
      {step === 'PREVIEW' && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 bg-white rounded-xl border border-slate-200/90 shadow-2xs">
          <input
            ref={reuploadInputRef}
            type="file"
            accept=".csv,.txt,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) processFile(f);
              e.target.value = '';
            }}
          />
          {/* Left: Active File Pill + Inline Change File */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-slate-50 rounded-full border border-slate-200/80 text-xs">
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#2652C8] shrink-0" />
              <span className="font-mono font-bold text-slate-900 truncate max-w-[180px]" title={fileName}>
                {fileName}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-600 font-semibold">
                {(isElecFnoImport ? elecFnoPreviewRows.length : parsedTrades.length).toLocaleString()} rows
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 text-[11px]">
              {detectedTemplate?.name || tradeTemplates.find((t) => t.code === selectedTemplateCode)?.name || (isElecFnoImport ? 'Elec F&O' : 'Standard')}
              {detectedTemplate && (
                <span className="text-[9px] bg-emerald-200/70 text-emerald-800 font-semibold px-1.5 rounded-full">
                  Auto
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => reuploadInputRef.current?.click()}
              disabled={isProcessing}
              className="h-7 px-2.5 rounded-full text-[11px] font-semibold text-[#2652C8] bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors inline-flex items-center gap-1 cursor-pointer"
              title="Upload a different file without canceling"
            >
              <UploadCloud className="w-3 h-3" />
              <span>Change File</span>
            </button>
          </div>

          {/* Center: Inline Broker Selector Dropdown for Processed Data */}
          <div className="flex items-center gap-2 bg-slate-50/90 px-3 py-1.5 rounded-xl border border-slate-200/90 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
              Broker:
            </span>
            <div className="w-48 sm:w-56">
              <UniversalDropdown
                value={selectedBrokerId}
                loading={isLoadingBrokers}
                options={brokers.map((b) => ({
                  value: b.id,
                  label: `${b.name} (${b.code})`,
                }))}
                onChange={(val) => {
                  setSelectedBrokerId(val);
                  notify.success('Broker Updated', { description: 'Target broker updated for this import.' });
                }}
                placeholder="Select Broker..."
                disabled={isProcessing || isLoadingBrokers}
                onAddClick={() => setShowBrokerModal(true)}
                addLabel="Add Broker"
              />
            </div>
          </div>

          {/* Right: Cancel & Import Action Buttons */}
          <div className="flex items-center gap-2 self-end lg:self-auto shrink-0">
            <button
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer shadow-2xs active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-400" />
              <span>Cancel</span>
            </button>
            {isElecFnoImport ? (
              <button
                onClick={handleConfirmElecFnoImport}
                disabled={isProcessing || selectedValidElecFnoCount === 0}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#2652C8] hover:bg-[#1E40AF] text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all duration-200 active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Importing…</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    <span>Import {selectedValidElecFnoCount.toLocaleString()} Selected Trades</span>
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={handleConfirmImport}
                disabled={validRowsCount === 0 || isProcessing || isValidating}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#2652C8] hover:bg-[#1E40AF] text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all duration-200 active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Importing…</span>
                  </>
                ) : isValidating ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Validating…</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    <span>Import {validRowsCount.toLocaleString()} Valid Trades</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Step = UPLOAD Configuration & File Dropzone (Intelligent, compact single card) */}
      {step === 'UPLOAD' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-2xs space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="form-field">
                <label className="h-5 text-xs font-semibold text-slate-700 uppercase tracking-wide flex items-center justify-between gap-2 mb-1.5">
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    Select Broker <span className="text-rose-500">*</span>
                    {isLoadingBrokers && <RefreshCw className="w-3 h-3 text-blue-500 animate-spin" />}
                  </span>
                  {!selectedBrokerId && !isLoadingBrokers && (
                    <span className="text-[10px] text-rose-600 font-semibold bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200 whitespace-nowrap leading-none">
                      Required
                    </span>
                  )}
                </label>
                <UniversalDropdown
                  value={selectedBrokerId}
                  loading={isLoadingBrokers}
                  options={brokers.map((b) => ({
                    value: b.id,
                    label: `${b.name} (${b.code})`,
                  }))}
                  onChange={(val) => setSelectedBrokerId(val)}
                  placeholder="Select Broker for Settlement..."
                  disabled={isProcessing || isLoadingBrokers}
                  onAddClick={() => setShowBrokerModal(true)}
                  addLabel="Add Broker"
                />
              </div>

              <div className="form-field">
                <label className="h-5 text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center justify-between gap-2">
                  <span className="whitespace-nowrap">Trade Format</span>
                  {detectedTemplate && (
                    <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 whitespace-nowrap leading-none">
                      Auto-detected
                    </span>
                  )}
                </label>
                <UniversalDropdown
                  value={selectedTemplateCode}
                  options={[
                    { value: 'AUTO', label: 'Auto (Auto Detect)' },
                    ...tradeTemplates.map((t) => ({
                      value: t.code,
                      label: `${t.name} (${t.code})`,
                    })),
                  ]}
                  onChange={(val) => {
                    setSelectedTemplateCode(val);
                    if (val === 'AUTO') {
                      setDetectedTemplate(null);
                    } else {
                      const found = tradeTemplates.find((t) => t.code === val);
                      if (found) setDetectedTemplate(found);
                      if (val === 'ELEC_FNO_TRADE' || val === 'ELEC_TRADE') {
                        setSelectedImportType('elec_fno_trade');
                      }
                    }
                  }}
                  disabled={isProcessing}
                />
              </div>
            </div>

            {/* Direct File Dropzone / Selected File Card */}
            <div className="pt-2">
              <UniversalFileUploader
                onFileSelect={processFile}
                onClear={handleClearFile}
                isProcessing={isProcessing}
                fileName={fileName}
                isInvalid={Boolean(fileValidationError)}
                accept=".txt, .csv, .xlsx, .xls"
                title="Select or drop trade file"
                description="Supports CSV, TXT, Excel files (.xlsx, .xls) up to 25MB."
              />
            </div>
          </div>
        </div>
      )}

      {/* Step = PREVIEW Executive KPI Stat Strip (Dashboard Double-Bezel Architecture) */}
      {step === 'PREVIEW' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Trades in File */}
          <div className="bg-slate-100/70 p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-xs transition-all">
            <div className="bg-white p-4 rounded-[calc(1rem-0.375rem)] border border-slate-100 flex items-center justify-between h-full">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total File Trades
                </div>
                <div className="text-2xl font-extrabold font-mono text-slate-900 mt-1">
                  {(isElecFnoImport ? elecFnoPreviewRows.length : parsedTrades.length).toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-medium">
                  {isElecFnoImport ? (
                    <span>
                      <strong className="text-slate-800 font-semibold">{activeElecFnoRows.length}</strong> active •{' '}
                      <strong className="text-rose-600 font-semibold">{elecFnoPreviewRows.length - activeElecFnoRows.length}</strong> excluded (X)
                    </span>
                  ) : (
                    <span className="truncate max-w-[160px] inline-block font-mono">{fileName}</span>
                  )}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200/70 flex items-center justify-center text-[#2652C8]">
                <FileSpreadsheet className="w-5 h-5 stroke-[2]" />
              </div>
            </div>
          </div>

          {/* Card 2: Valid & Ready */}
          <div className="bg-slate-100/70 p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-xs transition-all">
            <div className="bg-white p-4 rounded-[calc(1rem-0.375rem)] border border-slate-100 flex items-center justify-between h-full">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                  Valid &amp; Ready
                </div>
                <div className="text-2xl font-extrabold font-mono text-emerald-700 mt-1">
                  {(isElecFnoImport ? validElecFnoRowsCount : validFuturesCount).toLocaleString()}
                </div>
                <div className="text-[11px] text-emerald-600/90 mt-1 font-medium">
                  Ready for ledger commit
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-600">
                <CheckCircle className="w-5 h-5 stroke-[2.2]" />
              </div>
            </div>
          </div>

          {/* Card 3: Unmapped Entities */}
          <div className="bg-slate-100/70 p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-xs transition-all">
            <div className="bg-white p-4 rounded-[calc(1rem-0.375rem)] border border-slate-100 flex items-center justify-between h-full">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
                  Unmapped Entities
                </div>
                <div className="text-2xl font-extrabold font-mono text-amber-700 mt-1">
                  {(isElecFnoImport ? invalidElecFnoRowsCount : invalidFuturesCount).toLocaleString()}
                </div>
                <div className="text-[11px] text-amber-700/80 mt-1 font-medium">
                  Requires client / script mapping
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-amber-600">
                <AlertTriangle className="w-5 h-5 stroke-[2.2]" />
              </div>
            </div>
          </div>

          {/* Card 4: Database Validation Status */}
          <div className="bg-slate-100/70 p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-xs transition-all">
            <div className="bg-white p-4 rounded-[calc(1rem-0.375rem)] border border-slate-100 flex items-center justify-between h-full">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Database Check
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`w-2 h-2 rounded-full ${isValidatingMasterData ? 'bg-amber-400 animate-ping' : 'bg-emerald-500'}`} />
                  <span className="text-sm font-bold text-slate-900">
                    {isValidatingMasterData ? 'Verifying DB...' : 'Up to Date'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRevalidateAll}
                  disabled={isValidatingMasterData}
                  className="text-[11px] font-semibold text-[#2652C8] hover:text-[#1F42A3] inline-flex items-center gap-1.5 cursor-pointer transition-colors mt-0.5"
                >
                  <RefreshCw className={`w-3 h-3 ${isValidatingMasterData ? 'animate-spin' : ''}`} />
                  <span>Rerun Checks</span>
                </button>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-500">
                <RefreshCw className="w-5 h-5" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overwritten Market Lot Banner for IU & DINR_F */}
      {step === 'PREVIEW' && lotOverrideSummary.total > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-3 shadow-2xs">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 space-y-0.5">
            <div className="font-bold">
              Lot Size Overwritten from Scripts Table ({lotOverrideSummary.total.toLocaleString()}{' '}
              {lotOverrideSummary.total === 1 ? 'trade' : 'trades'})
            </div>
            <p className="text-amber-800">
              Incoming file lot sizes were replaced with the configured Scripts Master lot size for:{' '}
              {Object.entries(lotOverrideSummary.byScript)
                .map(([code, info]) => `${code} (${info.count} trades → ${info.scriptLot})`)
                .join(', ')}.
            </p>
          </div>
        </div>
      )}

      {/* Step = PREVIEW Filters */}
      {step === 'PREVIEW' && (
        <ImportFilterBar
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          searchColumn={searchColumn}
          setSearchColumn={setSearchColumn}
          exactMatch={exactMatch}
          setExactMatch={setExactMatch}
          showValidOnly={showValidOnly}
          setShowValidOnly={setShowValidOnly}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          resetPage={() => setElecFnoCurrentPage(1)}
        />
      )}

      {/* Step = PREVIEW ElecFno */}
      {step === 'PREVIEW' && isElecFnoImport && elecFnoPreviewRows.length > 0 && (
        <ElecPreviewTable
          elecFnoPreviewRows={elecFnoPreviewRows}
          setElecFnoPreviewRows={setElecFnoPreviewRows}
          clients={clients}
          exchanges={exchanges}
          scripts={scripts}
          brokerages={brokerages}
          getElecFnoRowValidation={getElecFnoRowValidation}
          searchQuery={searchQuery}
          searchColumn={searchColumn}
          exactMatch={exactMatch}
          showValidOnly={showValidOnly}
          statusFilter={statusFilter}
          elecFnoCurrentPage={elecFnoCurrentPage}
          setElecFnoCurrentPage={setElecFnoCurrentPage}
          elecFnoPageSize={elecFnoPageSize}
          setElecFnoPageSize={setElecFnoPageSize}
          elecFnoDebugSample={elecFnoDebugSample}
          isValidatingMasterData={isValidatingMasterData}
          onDoubleClickClient={handleClientDoubleClick}
          onDoubleClickScript={handleElecFnoScriptDoubleClick}
          onDoubleClickExchange={handleExchangeDoubleClick}
          onDoubleClickCurrency={handleCurrencyDoubleClick}
        />
      )}

      {/* Step = PREVIEW Standard F&O */}
      {step === 'PREVIEW' && !isElecFnoImport && (
        <NormalPreviewTable
          totalRows={parsedTrades.length}
          validFuturesCount={validFuturesCount}
          invalidFuturesCount={invalidFuturesCount}
          skippedOptionsCount={optionRows.length}
          futureRows={futureRows}
          optionRows={optionRows}
          previewRows={previewRows}
          setPreviewRows={setPreviewRows}
          normalizedRows={normalizedRows}
          setNormalizedRows={setNormalizedRows}
          clients={clients}
          exchanges={exchanges}
          scripts={scripts}
          brokerages={brokerages}
          isProcessing={isProcessing}
          handleRevalidate={handleRevalidate}
          searchQuery={searchQuery}
          searchColumn={searchColumn}
          exactMatch={exactMatch}
          showValidOnly={showValidOnly}
          statusFilter={statusFilter}
          onDoubleClickClient={handleClientDoubleClick}
          onDoubleClickScript={handleElecFnoScriptDoubleClick}
        />
      )}

      {/* Step = RESULT */}
      {step === 'RESULT' && importResult && (
        <ImportResultPanel
          importResult={importResult}
          fileName={fileName}
          onReset={handleReset}
          onBack={onBack}
        />
      )}

      {/* Entity Creation Modals */}
      {showBrokerModal &&
        createPortal(
          <FormModal
            entityLabel="Broker"
            groupName="Sundry Creditors"
            accounts={brokers}
            onClose={() => setShowBrokerModal(false)}
            onSuccess={async () => {
              setShowBrokerModal(false);
              await fetchBrokers();
            }}
          />,
          document.body
        )}

      {showClientModal &&
        createPortal(
          <FormModal
            entityLabel="Client"
            groupName="Sundry Debtors"
            initialData={clientModalInitialData}
            accounts={clients}
            onClose={() => setShowClientModal(false)}
            onSuccess={async () => {
              setShowClientModal(false);
              await fetchClients();
              if (!isElecFnoImport) handleRevalidate();
            }}
          />,
          document.body
        )}

      {showScriptModal &&
        createPortal(
          <ScriptFormModal
            initialData={scriptModalInitialData}
            exchanges={exchanges}
            currencies={currencies}
            scripts={scripts}
            onClose={() => setShowScriptModal(false)}
            onSuccess={async () => {
              setShowScriptModal(false);
              await fetchScripts();
              await fetchExchanges();
              if (!isElecFnoImport) handleRevalidate();
            }}
          />,
          document.body
        )}

      {showExchangeModal &&
        createPortal(
          <ExchangeFormModal
            initialData={exchangeModalInitialData}
            onClose={() => setShowExchangeModal(false)}
            onSuccess={async () => {
              setShowExchangeModal(false);
              await fetchExchanges();
              await fetchScripts();
            }}
          />,
          document.body
        )}

      {showCurrencyModal &&
        createPortal(
          <CurrencyFormModal
            initialData={currencyModalInitialData}
            onClose={() => setShowCurrencyModal(false)}
            onSuccess={async () => {
              setShowCurrencyModal(false);
              await fetchCurrencies();
            }}
          />,
          document.body
        )}

      {importProgress &&
        createPortal(
          <div className="fixed inset-0 z-200000 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
            <div className="card w-120 max-w-[92vw] p-6 bg-white shadow-2xl border border-slate-200 rounded-xl space-y-6 text-center">
              <div className="mx-auto w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 animate-pulse">
                <RefreshCw className="w-6 h-6 animate-spin" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-800">Importing Trades to Database</h3>
                <p className="text-xs text-slate-500 font-medium">{importProgress.phase}</p>
              </div>

              {/* Progress Bar Container */}
              <div className="space-y-2">
                <div className="w-full h-3 bg-slate-100 rounded-md overflow-hidden border border-slate-200/80 p-0.5">
                  <div
                    className="h-full bg-emerald-500 rounded-md transition-all duration-300 ease-out"
                    style={{ width: `${importProgress.percentage}%` }}
                  />
                </div>
                <div className="flex justify-between items-center text-[11px] font-mono text-slate-600 font-semibold px-1">
                  <span>{importProgress.current.toLocaleString()} / {importProgress.total.toLocaleString()} rows</span>
                  <span className="text-emerald-700 font-bold">{importProgress.percentage}%</span>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
