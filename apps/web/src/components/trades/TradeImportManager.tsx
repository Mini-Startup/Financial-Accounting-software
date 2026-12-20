'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { UniversalFileUploader } from '../ui/UniversalFileUploader';
import { notify } from '../../utils/toastNotify';
import { ArrowLeft, RefreshCw, FileSpreadsheet, AlertCircle, CheckCircle, AlertTriangle, UploadCloud, Check } from 'lucide-react';
import { KpiCard } from '../ui/KpiCard';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { cn } from '../../utils/cn';
import {
  parseTradeFile,
  parseTradesWithDynamicTemplate,
  parseDubaiTradeFile,
  validateTradeImportFile,
  type FileValidationResult,
  type DubaiParsedTrade,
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
import { generateDubaiSecurityName, cleanScriptFullName } from './tradeImportHelpers';
import { ImportFilterBar, StatusFilterType } from './ImportFilterBar';
import { DubaiPreviewTable } from './DubaiPreviewTable';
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
    dubaiPreviewRows,
    setDubaiPreviewRows,
    resetImportState,
  } = useTradeImport();

  const [tradeTemplates, setTradeTemplates] = useState<FileImportTemplateOption[]>(DEFAULT_TRADE_TEMPLATES);
  const isDubaiImport = selectedTemplateCode === 'DUBAI_FNO_TRADE' || selectedTemplateCode === 'ELEC_TRADE' || selectedImportType === 'dubai_trade_fno';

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

  const [dubaiCurrentPage, setDubaiCurrentPage] = useState(1);
  const [dubaiPageSize, setDubaiPageSize] = useState(50);
  const [dubaiDebugSample, setDubaiDebugSample] = useState<string>('');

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
        apiFetch('/account-masters?group=Sundry Creditors')
          .then(async (res) => {
            if (res.ok && isMounted) {
              const brData = await res.json();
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
          apiFetch('/exchanges'),
          apiFetch('/account-masters?group=Sundry Debtors'),
          apiFetch('/scripts'),
          apiFetch('/currencies'),
          apiFetch('/brokerages'),
        ]);

        if (!isMounted) return;

        if (exRes.ok) {
          const exData = await exRes.json();
          setExchanges(exData);
          if (exData.length > 0) {
            setSelectedExchangeId((prev) => prev || exData[0].id);
          }
        }

        if (clRes.ok) {
          const clData = await clRes.json();
          setClients(clData);
        }

        if (scRes.ok) {
          const scData = await scRes.json();
          setScripts(scData);
        }

        if (curRes.ok) {
          const curData = await curRes.json();
          setCurrencies(curData);
        }

        if (brkRes.ok) {
          const brkData = await brkRes.json();
          setBrokerages(brkData);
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
      const exRes = await apiFetch('/exchanges');
      if (exRes.ok) {
        const exData = await exRes.json();
        setExchanges(exData);
      }
    } catch (err) {
      console.error('Failed to fetch exchanges:', err);
    }
  };

  const fetchScripts = async () => {
    try {
      const scRes = await apiFetch('/scripts');
      if (scRes.ok) {
        const scData = await scRes.json();
        setScripts(scData);
      }
    } catch (err) {
      console.error('Failed to fetch scripts:', err);
    }
  };

  const fetchBrokers = async () => {
    try {
      setIsLoadingBrokers(true);
      const brRes = await apiFetch('/account-masters?group=Sundry Creditors');
      if (brRes.ok) {
        const brData = await brRes.json();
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
      const clRes = await apiFetch('/account-masters?group=Sundry Debtors');
      if (clRes.ok) {
        const clData = await clRes.json();
        setClients(clData);
      }
    } catch (err) {
      console.error('Failed to fetch clients:', err);
    }
  };

  const fetchCurrencies = async () => {
    try {
      const curRes = await apiFetch('/currencies');
      if (curRes.ok) {
        const curData = await curRes.json();
        setCurrencies(curData);
      }
    } catch (err) {
      console.error('Failed to fetch currencies:', err);
    }
  };

  const handleRevalidateAll = async (silent = false) => {
    setIsValidatingMasterData(true);
    try {
      const [exRes, brRes, clRes, scRes, curRes, brkRes] = await Promise.all([
        apiFetch('/exchanges'),
        apiFetch('/account-masters?group=Sundry Creditors'),
        apiFetch('/account-masters?group=Sundry Debtors'),
        apiFetch('/scripts'),
        apiFetch('/currencies'),
        apiFetch('/brokerages'),
      ]);

      if (exRes.ok) setExchanges(await exRes.json());
      if (brRes.ok) setBrokers(await brRes.json());
      if (clRes.ok) setClients(await clRes.json());
      if (scRes.ok) setScripts(await scRes.json());
      if (curRes.ok) setCurrencies(await curRes.json());
      if (brkRes.ok) setBrokerages(await brkRes.json());

      if (!isDubaiImport) {
        await handleRevalidate(silent);
      }
      if (!silent) {
        notify.success('Validation updated', {
          id: 'trade-import-revalidate',
          description: 'Database validation checks refreshed.',
        });
      }
    } catch (err) {
      console.error('Failed to revalidate master data:', err);
      if (!silent) {
        notify.error('Validation check failed', {
          id: 'trade-import-revalidate',
          description: 'Failed to rerun checks.',
        });
      }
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

  const handleDubaiScriptDoubleClick = (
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

  const getDubaiRowValidation = useCallback((row: DubaiParsedTrade) => {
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

    // ── Auto-Detect Template if in AUTO mode (single toast strategy — no storm) ──
    let activeTemplate = tradeTemplates.find((t) => t.code === selectedTemplateCode);
    let activeCode = selectedTemplateCode;
    let detectedName: string | null = null;
    if (selectedTemplateCode === 'AUTO') {
      const matched = detectFileTemplate(content, tradeTemplates);
      if (matched) {
        activeTemplate = matched;
        activeCode = matched.code;
        detectedName = matched.name;
        setSelectedTemplateCode(matched.code);
        setDetectedTemplate(matched);
        if (matched.code === 'DUBAI_FNO_TRADE' || matched.code === 'ELEC_TRADE') {
          setSelectedImportType('dubai_trade_fno');
        }
      } else {
        activeTemplate = tradeTemplates[0];
        activeCode = tradeTemplates[0]?.code || 'DUBAI_FNO_TRADE';
        setSelectedTemplateCode(activeCode);
      }
    }

    // ── Pre-Parse File Validation Layer ──
    const validation = validateTradeImportFile(content, activeTemplate);
    if (!validation.isValid) {
      setFileValidationError(validation);
      notify.error(validation.isCrossFileMismatch ? 'Wrong file uploaded' : 'Invalid trade file format', {
        id: 'trade-import-upload',
        description: validation.errors[0] || 'File format does not match Trade file schema.',
        duration: 8000,
      });
      setIsProcessing(false);
      return;
    }

    try {
      const isDynamicTrade = Boolean(activeTemplate) || activeCode === 'DUBAI_FNO_TRADE' || activeCode === 'ELEC_TRADE' || isDubaiImport;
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
        setDubaiPreviewRows(deselectedTrades);
        setDubaiDebugSample(tradeResult.debugSampleCsv || '');
        setDubaiCurrentPage(1);
        setStep('PREVIEW');
        const skipMsg = tradeResult.skippedOptionsCount ? ` · ${tradeResult.skippedOptionsCount.toLocaleString()} options skipped` : '';
        const tplMsg = detectedName ? ` · ${detectedName}` : '';
        notify.success(`Parsed ${tradeResult.trades.length.toLocaleString()} trades`, {
          id: 'trade-import-upload',
          description: `Ready for review${tplMsg}${skipMsg}.`,
        });

        setIsValidatingMasterData(true);
        setTimeout(async () => {
          await handleRevalidateAll(true);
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
      notify.success(`Parsed & validated ${parseResult.trades.length.toLocaleString()} trades`, {
        id: 'trade-import-upload',
        description: detectedName ? `Template: ${detectedName}.` : 'All records checked against master data.',
      });
    } catch (err: any) {
      notify.error('Upload Error', { description: err.message || 'Error uploading file' });
      if (step === 'UPLOAD') {
        setFileName('');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRevalidate = async (silent = false) => {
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
      if (!silent) {
        notify.success('Validation updated', {
          id: 'trade-import-revalidate',
          description: 'Validation updated with latest database records.',
        });
      }
    } catch (err: any) {
      if (!silent) {
        notify.error('Re-validation failed', {
          id: 'trade-import-revalidate',
          description: err.message || 'Error re-validating trades',
        });
      }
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

  const handleConfirmDubaiImport = async () => {
    setIsProcessing(true);
    setImportProgress({
      current: 0,
      total: 0,
      percentage: 0,
      phase: 'Preparing trade records for bulk insertion...',
    });

    try {
      const activeDubaiRows = dubaiPreviewRows.filter((r) => !r.typeCode.toUpperCase().includes('X'));
      // Only import rows that are selected and pass validation
      const validActiveRows = activeDubaiRows.filter(
        (r) => r.selected === true && getDubaiRowValidation(r).isValid
      );

      if (validActiveRows.length === 0) {
        notify.error('Selection Required', { description: 'No selected valid trades found to import. Please select at least one trade.' });
        setIsProcessing(false);
        setImportProgress(null);
        return;
      }

      const formattedRows = validActiveRows.map((r, idx) => {
        const val = getDubaiRowValidation(r);
        const scriptObj = scripts.find(
          (s) => s.shortName.toUpperCase() === (r.tickCode || '').toUpperCase()
        );
        const generatedSecName = generateDubaiSecurityName(r, scriptObj);

        return {
          tradeNumber: `DUB-${Date.now()}-${idx + 1}`,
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
          terminal: 'DUBAI',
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
    setDubaiPreviewRows([]);
    setDubaiCurrentPage(1);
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

  const activeDubaiRows = useMemo(() => {
    return dubaiPreviewRows.filter((r) => !r.typeCode?.toUpperCase().includes('X'));
  }, [dubaiPreviewRows]);

  const validDubaiRowsCount = useMemo(() => {
    return activeDubaiRows.filter((r) => getDubaiRowValidation(r).isValid).length;
  }, [activeDubaiRows, getDubaiRowValidation]);

  const selectedValidDubaiCount = useMemo(() => {
    return activeDubaiRows.filter((r) => r.selected !== false && getDubaiRowValidation(r).isValid).length;
  }, [activeDubaiRows, getDubaiRowValidation]);

  const invalidDubaiRowsCount = activeDubaiRows.length - validDubaiRowsCount;

  const currentStepIndex =
    step === 'UPLOAD' ? 0 : step === 'PREVIEW' ? (isProcessing ? 3 : 2) : 4;
  const STEPS = ['Upload', 'Map', 'Review', 'Commit'];

  return (
    <div className="max-w-full mx-auto space-y-4">
      {/* 4-Step Indicator */}
      <ol className="flex items-center gap-2 px-3.5 py-2.5 bg-white border border-[#E2E8F0] rounded-[12px] text-[12px] select-none overflow-x-auto">
        {STEPS.map((label, idx) => {
          const isDone = idx < currentStepIndex;
          const isActive = idx === currentStepIndex || (step === 'PREVIEW' && idx === 1 && isValidatingMasterData);
          return (
            <li key={label} className="flex items-center gap-2 shrink-0">
              <span
                className={cn(
                  'w-5 h-5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center tabular-nums',
                  isDone
                    ? 'bg-[#067647] text-white'
                    : isActive
                      ? 'bg-[#2358D5] text-white'
                      : 'bg-[#F1F5F9] text-[#64748B]'
                )}
              >
                {isDone ? <Check className="w-3 h-3" /> : idx + 1}
              </span>
              <span
                className={cn(
                  'font-medium',
                  isActive ? 'text-[#0F172A] font-semibold' : isDone ? 'text-[#067647]' : 'text-[#64748B]'
                )}
              >
                {label}
              </span>
              {idx < STEPS.length - 1 && <span className="w-6 h-px bg-[#E2E8F0] mx-1" />}
            </li>
          );
        })}
      </ol>

      {/* File & Broker Context Bar for Preview Step (primary actions moved to sticky bottom bar) */}
      {step === 'PREVIEW' && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 bg-white rounded-[12px] border border-[#E2E8F0]">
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
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#F8FAFC] rounded-[8px] border border-[#E2E8F0] text-[12px]">
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#475569] shrink-0" />
              <span className="font-mono font-medium text-[#0F172A] truncate max-w-[180px]" title={fileName}>
                {fileName}
              </span>
              <span className="text-[#CBD5E1]">·</span>
              <span className="text-[#64748B] tabular-nums">
                {(isDubaiImport ? dubaiPreviewRows.length : parsedTrades.length).toLocaleString()} rows
              </span>
            </div>
            <Badge variant="category">
              {detectedTemplate?.name || tradeTemplates.find((t) => t.code === selectedTemplateCode)?.name || (isDubaiImport ? 'Dubai F&O' : 'Standard')}
            </Badge>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isProcessing}
              onClick={() => reuploadInputRef.current?.click()}
              icon={<UploadCloud className="w-3.5 h-3.5" />}
            >
              Change file
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-[#475569] whitespace-nowrap">
              Broker:
            </span>
            <div className="w-52">
              <UniversalDropdown
                value={selectedBrokerId}
                loading={isLoadingBrokers}
                options={brokers.map((b) => ({
                  value: b.id,
                  label: b.name || b.code,
                  sublabel: b.code,
                }))}
                onChange={(val) => setSelectedBrokerId(val)}
                placeholder="Select broker…"
                disabled={isProcessing || isLoadingBrokers}
                onAddClick={() => setShowBrokerModal(true)}
                addLabel="Add broker"
                triggerClassName="h-[32px] min-h-[32px] text-[12px]"
              />
            </div>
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
                      if (val === 'DUBAI_FNO_TRADE' || val === 'ELEC_TRADE') {
                        setSelectedImportType('dubai_trade_fno');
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

      {/* Step = PREVIEW Clickable KPI Stat Strip (acts as status filters) */}
      {step === 'PREVIEW' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard
            label="Total trades"
            value={(isDubaiImport ? dubaiPreviewRows.length : parsedTrades.length).toLocaleString()}
            active={statusFilter === 'ALL'}
            onClick={() => {
              setStatusFilter('ALL');
              setShowValidOnly(false);
              setDubaiCurrentPage(1);
            }}
            icon={<FileSpreadsheet className="w-4 h-4" />}
            subtext={
              isDubaiImport
                ? `${activeDubaiRows.length} active · ${dubaiPreviewRows.length - activeDubaiRows.length} excluded`
                : 'Click to show all rows'
            }
          />
          <KpiCard
            label="Valid & ready"
            value={(isDubaiImport ? validDubaiRowsCount : validFuturesCount).toLocaleString()}
            active={statusFilter === 'VALID'}
            onClick={() => {
              setStatusFilter('VALID');
              setShowValidOnly(false);
              setDubaiCurrentPage(1);
            }}
            icon={<CheckCircle className="w-4 h-4 text-[#067647]" />}
            subtext="Click to filter valid rows"
          />
          <KpiCard
            label="Unmapped / invalid"
            value={(isDubaiImport ? invalidDubaiRowsCount : invalidFuturesCount).toLocaleString()}
            active={statusFilter === 'INVALID'}
            onClick={() => {
              setStatusFilter('INVALID');
              setShowValidOnly(false);
              setDubaiCurrentPage(1);
            }}
            icon={<AlertTriangle className="w-4 h-4 text-[#93370D]" />}
            subtext="Requires client or script mapping"
          />
          <KpiCard
            label="Database check"
            value={isValidatingMasterData ? 'Verifying…' : 'Up to date'}
            onClick={() => {
              if (!isValidatingMasterData) handleRevalidateAll(false);
            }}
            icon={<RefreshCw className={cn('w-4 h-4', isValidatingMasterData && 'animate-spin')} />}
            subtext="Click to rerun checks"
          />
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
          resetPage={() => setDubaiCurrentPage(1)}
        />
      )}

      {/* Step = PREVIEW Dubai */}
      {step === 'PREVIEW' && isDubaiImport && dubaiPreviewRows.length > 0 && (
        <DubaiPreviewTable
          dubaiPreviewRows={dubaiPreviewRows}
          setDubaiPreviewRows={setDubaiPreviewRows}
          clients={clients}
          exchanges={exchanges}
          scripts={scripts}
          brokerages={brokerages}
          getDubaiRowValidation={getDubaiRowValidation}
          searchQuery={searchQuery}
          searchColumn={searchColumn}
          exactMatch={exactMatch}
          showValidOnly={showValidOnly}
          statusFilter={statusFilter}
          dubaiCurrentPage={dubaiCurrentPage}
          setDubaiCurrentPage={setDubaiCurrentPage}
          dubaiPageSize={dubaiPageSize}
          setDubaiPageSize={setDubaiPageSize}
          dubaiDebugSample={dubaiDebugSample}
          isValidatingMasterData={isValidatingMasterData}
          onDoubleClickClient={handleClientDoubleClick}
          onDoubleClickScript={handleDubaiScriptDoubleClick}
          onDoubleClickExchange={handleExchangeDoubleClick}
          onDoubleClickCurrency={handleCurrencyDoubleClick}
        />
      )}

      {/* Step = PREVIEW Standard F&O */}
      {step === 'PREVIEW' && !isDubaiImport && (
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
          onDoubleClickScript={handleDubaiScriptDoubleClick}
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

      {/* Sticky Bottom Action Bar for Preview Step */}
      {step === 'PREVIEW' && (
        <div className="sticky bottom-0 z-20 -mx-1 px-4 py-3 bg-white border border-[#E2E8F0] rounded-[12px] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[12.5px] text-[#475569] tabular-nums">
            {isDubaiImport ? (
              <>
                <strong className="font-semibold text-[#0F172A]">
                  {selectedValidDubaiCount.toLocaleString()}
                </strong>{' '}
                of {activeDubaiRows.length.toLocaleString()} trades selected
              </>
            ) : (
              <>
                <strong className="font-semibold text-[#0F172A]">
                  {validRowsCount.toLocaleString()}
                </strong>{' '}
                valid of {futureRows.length.toLocaleString()} futures rows
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleReset}
              disabled={isProcessing}
              icon={<ArrowLeft className="w-3.5 h-3.5" />}
            >
              Cancel
            </Button>
            {isDubaiImport ? (
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={isProcessing}
                loadingText="Importing…"
                disabled={selectedValidDubaiCount === 0}
                disabledReason={
                  selectedValidDubaiCount === 0 ? 'Select at least one valid trade' : undefined
                }
                onClick={handleConfirmDubaiImport}
                icon={<CheckCircle className="w-4 h-4" />}
              >
                Import {selectedValidDubaiCount.toLocaleString()} of {activeDubaiRows.length.toLocaleString()}
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={isProcessing || isValidating}
                loadingText={isValidating ? 'Validating…' : 'Importing…'}
                disabled={validRowsCount === 0}
                disabledReason={validRowsCount === 0 ? 'No valid trades to import' : undefined}
                onClick={handleConfirmImport}
                icon={<CheckCircle className="w-4 h-4" />}
              >
                Import {validRowsCount.toLocaleString()} valid trades
              </Button>
            )}
          </div>
        </div>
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
              if (!isDubaiImport) handleRevalidate();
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
              if (!isDubaiImport) handleRevalidate();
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
