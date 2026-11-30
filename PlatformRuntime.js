/**
 * PlatformRuntime.js V4.00
 * Universal Financial UI Chassis & High-Impact Charting Engine
 * Calypso Dashboard Studio
 */

// ============================================================================
// 1. LIFECYCLE, IDENTITY, CONTRACT NORMALIZATION & THEME STATE MANAGEMENT
// ============================================================================

function toSafeDomId(value, fallback = 'item') {
    const normalized = String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return normalized || fallback;
}

function escapeHtmlAttr(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function initializeThemeDefault() { 
    document.body.classList.add('dark-mode'); 
    window.dashboardInitialTheme = 'dark'; 
}

function extractInitials(name) { 
    if (!name) return '--';
    const parts = name.trim().split(/\s+/);
    if (parts.length > 1) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
}

function hydrateProfileIdentity(source) {
    if (!source) return;
    const metadata = source.metadata || source;
    const profileName = source.generatedFor || metadata.generatedFor || metadata.userName || metadata.user || 'Authorized User';
    const userNameElem = document.getElementById('userNameAnchor');
    const userAvatarElem = document.getElementById('userAvatarAnchor');

    if (userNameElem) {
        userNameElem.textContent = profileName;
    }
    if (userAvatarElem) {
        userAvatarElem.textContent = extractInitials(profileName);
    }
}

function resolveValuationTimestamp(source) {
    if (!source) return null;
    return source.valuationtionDatetime ||
        source.valuationDatetime ||
        source.executionDatetime ||
        source.metadata?.extractedAt ||
        null;
}

function resolveDatasetKey(source) {
    if (!source) return 'default';
    if (typeof source === 'string') return source;
    if (source.bydataset && typeof source.bydataset === 'object') {
        const keys = Object.keys(source.bydataset);
        if (keys.length > 0) return keys[0];
    }
    const metadata = source.metadata || source;
    return metadata.templateId || metadata.domain || metadata.packageId || source.summary || source.id || 'default';
}

/**
 * Normalizes both new `bydataset` contract format and legacy `metadata`/`sampleData` format
 * into a unified map of domain entries: { [domainName]: normalizedDomainSchema }.
 */
function normalizeContractPayload(rawContract) {
    if (!rawContract || typeof rawContract !== 'object') return {};

    const normalizedDomains = {};
    const sharedMeta = {
        id: rawContract.id ?? rawContract.metadata?.id ?? null,
        summary: rawContract.summary ?? rawContract.metadata?.summary ?? '',
        description: rawContract.description ?? rawContract.metadata?.description ?? '',
        generatedFor: rawContract.generatedFor ?? rawContract.metadata?.generatedFor ?? '',
        contractFileName: rawContract.contractFileName ?? rawContract.metadata?.contractFileName ?? '',
        valuationtionDatetime: rawContract.valuationtionDatetime ?? rawContract.valuationDatetime ?? null,
        valuationDatetime: rawContract.valuationDatetime ?? rawContract.valuationtionDatetime ?? null,
        executionDatetime: rawContract.executionDatetime ?? null,
        extractedAt: resolveValuationTimestamp(rawContract),
        status: rawContract.status ?? 'COMPLETE',
        message: rawContract.message ?? '',
        templateId: rawContract.metadata?.templateId ?? rawContract.summary ?? rawContract.id ?? '',
        packageId: rawContract.metadata?.packageId ?? null,
        signature: rawContract.metadata?.signature ?? null
    };

    const normalizeColumn = (col) => {
        if (typeof col === 'string') {
            return { name: col, field: col, datatype: 'string', type: 'string' };
        }
        const colName = col.name || col.field || col.key;
        const colType = (col.datatype || col.type || 'string').toLowerCase();
        return {
            ...col,
            name: colName,
            field: colName,
            datatype: colType,
            type: colType
        };
    };

    const normalizePreset = (p) => ({
        key: p.key || p.name || p.field || p.label,
        name: p.key || p.name || p.field || p.label,
        alias: p.alias || p.label || p.key || p.name,
        label: p.alias || p.label || p.key || p.name,
        value: p.value ?? p.fixedValue ?? '-'
    });

    const normalizeExposed = (e) => {
        const keyName = e.key || e.name || e.field;
        const rawType = e.datatype || e.type || 'string';
        return {
            ...e,
            key: keyName,
            name: keyName,
            field: keyName,
            alias: e.alias || e.label || keyName,
            label: e.alias || e.label || keyName,
            datatype: rawType,
            type: rawType,
            defaultValue: e.defaultValue ?? e.value ?? ''
        };
    };

    // 1. New Format: `bydataset` object map
    if (rawContract.bydataset && typeof rawContract.bydataset === 'object' && !Array.isArray(rawContract.bydataset)) {
        Object.entries(rawContract.bydataset).forEach(([domainName, dsObj]) => {
            if (!dsObj || typeof dsObj !== 'object') return;
            const records = Array.isArray(dsObj.data) ? dsObj.data : (Array.isArray(dsObj.sampleData) ? dsObj.sampleData : []);
            const cols = Array.isArray(dsObj.columns) ? dsObj.columns.map(normalizeColumn) : [];
            const presets = Array.isArray(dsObj.presetCriteria) ? dsObj.presetCriteria.map(normalizePreset) : [];
            const exposed = Array.isArray(dsObj.exposedCriteria) ? dsObj.exposedCriteria.map(normalizeExposed) : [];

            normalizedDomains[domainName] = {
                ...rawContract,
                ...dsObj,
                domain: domainName,
                id: sharedMeta.id,
                summary: sharedMeta.summary,
                generatedFor: sharedMeta.generatedFor,
                contractFileName: sharedMeta.contractFileName,
                valuationtionDatetime: sharedMeta.valuationtionDatetime,
                valuationDatetime: sharedMeta.valuationDatetime,
                executionDatetime: sharedMeta.executionDatetime,
                duration: dsObj.duration ?? null,
                count: dsObj.count ?? records.length,
                metadata: {
                    ...sharedMeta,
                    domain: domainName,
                    templateId: sharedMeta.templateId || domainName
                },
                columns: cols,
                presetCriteria: presets,
                exposedCriteria: exposed,
                data: records,
                sampleData: records
            };
        });
        return normalizedDomains;
    }

    // 2. Legacy Format: Single flat contract with `metadata` / `columns` / `sampleData`
    const domainKey = resolveDatasetKey(rawContract);
    const records = Array.isArray(rawContract.data) ? rawContract.data : (Array.isArray(rawContract.sampleData) ? rawContract.sampleData : []);
    const cols = Array.isArray(rawContract.columns) ? rawContract.columns.map(normalizeColumn) : [];
    const presets = Array.isArray(rawContract.presetCriteria) ? rawContract.presetCriteria.map(normalizePreset) : [];
    const exposed = Array.isArray(rawContract.exposedCriteria) ? rawContract.exposedCriteria.map(normalizeExposed) : [];

    normalizedDomains[domainKey] = {
        ...rawContract,
        domain: domainKey,
        id: sharedMeta.id,
        summary: sharedMeta.summary,
        generatedFor: sharedMeta.generatedFor,
        contractFileName: sharedMeta.contractFileName,
        valuationtionDatetime: sharedMeta.valuationtionDatetime,
        valuationDatetime: sharedMeta.valuationDatetime,
        executionDatetime: sharedMeta.executionDatetime,
        metadata: {
            ...sharedMeta,
            ...(rawContract.metadata || {}),
            domain: domainKey
        },
        columns: cols,
        presetCriteria: presets,
        exposedCriteria: exposed,
        data: records,
        sampleData: records
    };

    return normalizedDomains;
}

function getPlatformThemeTokens() {
    const isLight = document.body.classList.contains('light-mode');
    return {
        isLight,
        textColor: isLight ? '#2d3748' : '#e2e8f0',
        textMuted: isLight ? '#718096' : '#94a3b8',
        gridColor: isLight ? 'rgba(226, 232, 240, 0.8)' : 'rgba(51, 65, 85, 0.4)',
        borderColor: isLight ? '#cbd5e1' : '#334155',
        palette: [
            '#38bdf8', // Sky Blue
            '#818cf8', // Indigo
            '#34d399', // Emerald
            '#f43f5e', // Rose
            '#fbbf24', // Amber
            '#a855f7', // Purple
            '#fb923c', // Orange
            '#2dd4bf', // Teal
            '#60a5fa'  // Blue
        ]
    };
}

// ============================================================================
// 2. UNIVERSAL FINANCIAL METRIC & DATE FORMATTERS
// ============================================================================

function formatMetricValue(value, formatSpec = {}) {
    if (value === null || value === undefined || isNaN(Number(value))) {
        return value !== null && value !== undefined ? String(value) : '--';
    }

    const num = Number(value);
    const style = (typeof formatSpec === 'string' ? formatSpec : formatSpec.style) || 'number';
    const currency = (typeof formatSpec === 'object' ? formatSpec.currency : null) || 'USD';
    const compact = (typeof formatSpec === 'object' && formatSpec.compact !== undefined) 
        ? formatSpec.compact 
        : (Math.abs(num) >= 1000000);

    try {
        if (style === 'currency') {
            if (compact) {
                const absVal = Math.abs(num);
                const sign = num < 0 ? '-' : '';
                const sym = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
                if (absVal >= 1e9) return `${sign}${sym}${(absVal / 1e9).toFixed(2)}B`;
                if (absVal >= 1e6) return `${sign}${sym}${(absVal / 1e6).toFixed(2)}M`;
                if (absVal >= 1e3) return `${sign}${sym}${(absVal / 1e3).toFixed(1)}K`;
            }
            return new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: currency,
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }).format(num);
        }

        if (style === 'percent') {
            const pctVal = Math.abs(num) <= 1 ? num * 100 : num;
            return `${pctVal.toFixed(2)}%`;
        }

        if (style === 'bps') {
            const bpsVal = Math.abs(num) <= 1 ? num * 10000 : num;
            return `${bpsVal.toFixed(1)} bps`;
        }

        if (style === 'integer') {
            return new Intl.NumberFormat('en-US', {
                maximumFractionDigits: 0
            }).format(num);
        }

        if (compact) {
            const absVal = Math.abs(num);
            const sign = num < 0 ? '-' : '';
            if (absVal >= 1e9) return `${sign}${(absVal / 1e9).toFixed(2)}B`;
            if (absVal >= 1e6) return `${sign}${(absVal / 1e6).toFixed(2)}M`;
            if (absVal >= 1e3) return `${sign}${(absVal / 1e3).toFixed(1)}K`;
        }

        return new Intl.NumberFormat('en-US', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(num);
    } catch (e) {
        return String(num);
    }
}

function formatSubtitleTimestamp(dateVal) { 
    if (!dateVal) return ''; 
    const d = new Date(dateVal); 
    if (isNaN(d.getTime())) return String(dateVal); 
    const months = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.']; 
    const monthStr = months[d.getMonth()]; 
    const day = d.getDate(); 
    const year = d.getFullYear(); 
    let hours = d.getHours(); 
    const minutes = String(d.getMinutes()).padStart(2, '0'); 
    const ampm = hours >= 12 ? 'PM' : 'AM'; 
    hours = hours % 12; 
    hours = hours ? hours : 12; 
    return `${monthStr} ${day}, ${year}, ${hours}:${minutes} ${ampm}`; 
}

function formatInputCriteriaDateMask(dateStr) { 
    if (!dateStr) return ''; 
    const d = new Date(dateStr); 
    if (!isNaN(d.getTime())) { 
        return formatSubtitleTimestamp(d); 
    } 
    return dateStr; 
}

function formatIsoToDatetimeLocal(dateStr) {
    if (!dateStr) return '';
    const cleanStr = String(dateStr).trim().replace(/\//g, '-');
    const d = new Date(cleanStr);
    if (isNaN(d.getTime())) {
        const fallbackMatch = cleanStr.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
        return fallbackMatch ? `${fallbackMatch[1]}T${fallbackMatch[2]}` : '';
    }
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ============================================================================
// 3. MULTI-CONTRACT CRITERIA DECK HARMONIZATION UTILITIES
// ============================================================================

function mergeCriteriaParameters(explicitParams = [], contractRegistry = {}) {
    const paramMap = new Map();

    const presetKeys = new Set();
    Object.values(contractRegistry || {}).forEach(contract => {
        if (!contract) return;
        const datasets = contract.bydataset ? Object.values(contract.bydataset) : [contract];
        datasets.forEach(ds => {
            const presets = ds.presetCriteria || ds.preDefinedParameters || ds.lockedFilters || [];
            if (Array.isArray(presets)) {
                presets.forEach(p => {
                    const k = (p.key || p.name || p.field || p.alias || p.label || '').trim().toLowerCase();
                    if (k) presetKeys.add(k);
                });
            }
        });
    });

    const registerParam = (p) => {
        if (!p) return;
        const fieldKey = (p.key || p.field || p.name || p.id || '').trim();
        if (!fieldKey) return;
        const canonicalKey = fieldKey.toLowerCase();

        if (presetKeys.has(canonicalKey)) return;

        const rawType = String(p.datatype || p.type || 'string').toLowerCase();
        const widgetType = p.widget || (
            rawType === 'datetime' ? 'datetime-local' :
            rawType === 'date' ? 'date' :
            rawType === 'number' ? 'number' :
            (p.options && Array.isArray(p.options)) ? 'select' : 'text'
        );

        if (!paramMap.has(canonicalKey)) {
            paramMap.set(canonicalKey, {
                id: p.id || `param-${toSafeDomId(fieldKey)}`,
                field: fieldKey,
                key: fieldKey,
                label: p.alias || p.label || fieldKey.replace(/_/g, ' '),
                type: rawType,
                datatype: rawType,
                widget: widgetType,
                defaultValue: p.defaultValue ?? p.value ?? '',
                options: p.options || undefined,
                required: Boolean(p.required)
            });
        } else {
            const existing = paramMap.get(canonicalKey);
            if (!existing.options && p.options) existing.options = p.options;
            if (!existing.defaultValue && (p.defaultValue || p.value)) {
                existing.defaultValue = p.defaultValue ?? p.value;
            }
        }
    };

    if (Array.isArray(explicitParams)) {
        explicitParams.forEach(registerParam);
    }

    Object.values(contractRegistry || {}).forEach(contract => {
        if (!contract) return;
        const datasets = contract.bydataset ? Object.values(contract.bydataset) : [contract];
        datasets.forEach(ds => {
            const exposed = ds.exposedCriteria || ds.parameters || ds.inputParameters || [];
            if (Array.isArray(exposed)) {
                exposed.forEach(item => {
                    registerParam({
                        key: item.key || item.name || item.field,
                        field: item.key || item.name || item.field,
                        alias: item.alias || item.label || item.key || item.name,
                        label: item.alias || item.label || item.key || item.name,
                        datatype: item.datatype || item.type,
                        type: item.datatype || item.type,
                        defaultValue: item.defaultValue ?? item.value,
                        options: item.options
                    });
                });
            }
        });
    });

    return Array.from(paramMap.values());
}

function extractPreDefinedAudits(explicitAudits = {}, contractRegistry = {}) {
    const domainsMap = {};

    if (explicitAudits && explicitAudits.domains && typeof explicitAudits.domains === 'object') {
        Object.keys(explicitAudits.domains).forEach(dom => {
            domainsMap[dom] = Array.isArray(explicitAudits.domains[dom]) 
                ? [...explicitAudits.domains[dom]] 
                : [];
        });
    }

    Object.keys(contractRegistry || {}).forEach(domName => {
        if (domName === 'default') return;
        const contract = contractRegistry[domName];
        if (!contract) return;

        // Handle raw contract with nested `bydataset` if passed directly
        if (contract.bydataset && typeof contract.bydataset === 'object') {
            Object.entries(contract.bydataset).forEach(([subDom, subDs]) => {
                if (!domainsMap[subDom]) domainsMap[subDom] = [];
                const presets = subDs.presetCriteria || subDs.preDefinedParameters || subDs.lockedFilters || [];
                if (Array.isArray(presets)) {
                    presets.forEach(p => {
                        const keyName = p.key || p.name || p.field || p.alias || p.label;
                        const displayLabel = p.alias || p.label || keyName;
                        const exists = domainsMap[subDom].some(existing => (existing.key || existing.name || existing.label) === keyName);
                        if (!exists) {
                            domainsMap[subDom].push({
                                key: keyName,
                                name: keyName,
                                alias: displayLabel,
                                label: displayLabel,
                                fixedValue: p.fixedValue ?? p.value ?? '-'
                            });
                        }
                    });
                }
            });
            return;
        }

        if (!domainsMap[domName]) {
            domainsMap[domName] = [];
        }

        const presets = contract.presetCriteria || contract.preDefinedParameters || contract.lockedFilters || [];
        if (Array.isArray(presets)) {
            presets.forEach(p => {
                const keyName = p.key || p.name || p.field || p.alias || p.label;
                const displayLabel = p.alias || p.label || keyName;
                const exists = domainsMap[domName].some(existing => (existing.key || existing.name || existing.label) === keyName);
                if (!exists) {
                    domainsMap[domName].push({
                        key: keyName,
                        name: keyName,
                        alias: displayLabel,
                        label: displayLabel,
                        fixedValue: p.fixedValue ?? p.value ?? '-'
                    });
                }
            });
        }
    });

    return domainsMap;
}

// ============================================================================
// 4. ADVANCED GENERIC CHART.JS SPECIFICATION FACTORY
// ============================================================================

function createChartColorGradient(ctx, hexColor, alphaTop = 0.35, alphaBottom = 0.0) {
    if (!ctx) return hexColor;
    try {
        const gradient = ctx.createLinearGradient(0, 0, 0, 320);
        gradient.addColorStop(0, hexToRgba(hexColor, alphaTop));
        gradient.addColorStop(1, hexToRgba(hexColor, alphaBottom));
        return gradient;
    } catch (e) {
        return hexColor;
    }
}

function hexToRgba(hex, alpha = 1) {
    let cleanHex = hex.replace('#', '');
    if (cleanHex.length === 3) {
        cleanHex = cleanHex.split('').map(c => c + c).join('');
    }
    const num = parseInt(cleanHex, 16);
    return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

function buildChartJsConfig(chartSpec, labels, seriesDataMap, canvasCtx = null, prebuiltDatasets = null) {
    const tokens = getPlatformThemeTokens();
    const isCombo = chartSpec.type === 'combo';
    const rootType = isCombo ? 'bar' : (chartSpec.type || 'bar');
    const isRadial = rootType === 'doughnut' || rootType === 'pie' || rootType === 'polarArea' || rootType === 'radar';
    const isHorizontal = chartSpec.indexAxis === 'y';

    let finalLabels = labels;
    let finalSeriesDataMap = seriesDataMap || {};

    if (Array.isArray(labels) && labels.length > 0 && typeof labels[0] === 'object' && !Array.isArray(labels[0])) {
        const dataset = labels;
        const dimensionKey = chartSpec.dimension || chartSpec.groupBy;
        finalLabels = [...new Set(dataset.map(row => row[dimensionKey]))].filter(v => v !== undefined && v !== null);
        finalSeriesDataMap = {};
        (chartSpec.series || []).forEach(s => {
            const mKey = s.metric || s.field;
            finalSeriesDataMap[mKey] = finalLabels.map(label => {
                const matched = dataset.filter(r => r[dimensionKey] === label);
                const vals = matched.map(r => Number(r[mKey]) || 0);
                if (s.aggregation ===
