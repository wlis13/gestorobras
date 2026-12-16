import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, FlatList,
  StyleSheet, Alert, ActivityIndicator, Platform, Modal, KeyboardAvoidingView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import { colors } from '../styles/globalStyles';
import { WebView } from 'react-native-webview';
import { BUDGET_LAYOUTS, buildBudgetHtmlForLayout, generateBudgetPdfForLayout } from '../budgetLayouts';
import { useObras } from '../context/ObraContext';
import { useAuth } from '../context/AuthContext';
import { getMyCompany, DEFAULT_BUDGET_MODULES, getBranchTerms } from '../services/companyService';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';
import { useTheme } from '../context/ThemeContext';

const MONTHS_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const todayPT = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')} de ${MONTHS_PT[d.getMonth()]} de ${d.getFullYear()}`;
};

const currentYear = () => String(new Date().getFullYear());
const newItem = (id) => ({ id, descricao: '' });
const newManualMaterial = (id) => ({
  id,
  descricao: '',
  // Vazia de propósito: mostra o placeholder "preencher" e a validação
  // de item incompleto cobra o preenchimento antes de gerar o PDF.
  quantidade: '',
  unidade: 'un',
  valorUnitario: '',
});
const newSquareMeterValue = (id, areaM2 = '') => ({
  id,
  descricao: '',
  areaMode: 'defined',
  areaM2: areaM2 ? String(areaM2).replace('.', ',') : '',
  precoM2: '',
});

const NOTAS_MAX = 300;
const PAGAMENTO_MAX = 120;
const UNITS = ['Dias', 'Semanas', 'Meses'];
const WARRANTY_UNITS = ['Anos'];
const BUDGET_OPTIONS = Array.from({ length: 999 }, (_, i) => String(i + 1).padStart(3, '0'));
const BUDGET_SEQUENCE_KEY = '@gestor_obras:budget_sequence_by_year';
const BUDGET_HISTORY_KEY = '@gestor_obras:budget_history_v1';
const BUDGET_HISTORY_LIMIT = 50;

// Módulos padrão (comportamento atual/BSS): tudo o que a tela já mostra
// continua aparecendo. etapas/veiculo/deslocamento/produtos não tinham
// seção própria, por isso começam desligados.
const DEFAULT_BUDGET_MODULES_FALLBACK = {
  area_m2: true,
  materiais: true,
  etapas: false,
  mao_de_obra: true,
  produtos: false,
  garantia: true,
  veiculo: false,
  deslocamento: false,
};

const onlyBooleanEntries = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.keys(value).reduce((acc, key) => {
    if (typeof value[key] === 'boolean') acc[key] = value[key];
    return acc;
  }, {});
};

const parseBudgetModules = (value) => {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      return onlyBooleanEntries(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return onlyBooleanEntries(value);
};

// Resolução dos módulos: padrão BSS <- padrão do ramo da empresa
// (DEFAULT_BUDGET_MODULES[branch]) <- budget_modules da empresa.
// Objetos parciais não escondem seções por omissão; só booleanos explícitos
// ligam/desligam. Sem empresa, o resultado é o comportamento atual.
const resolveBudgetModules = (company) => {
  if (!company) return { ...DEFAULT_BUDGET_MODULES_FALLBACK };
  const branch = clean(company.branch);
  const branchDefaults = branch
    ? onlyBooleanEntries(DEFAULT_BUDGET_MODULES?.[branch])
    : {};
  return {
    ...DEFAULT_BUDGET_MODULES_FALLBACK,
    ...branchDefaults,
    ...parseBudgetModules(company.budget_modules ?? company.budgetModules),
  };
};

// getMyCompany(userId) -> { data, error } (companyService). Tolerante a
// erro/ausência: qualquer falha devolve null e a tela/PDF usam o fallback.
const fetchCompanyForUser = async (userId) => {
  if (!userId || typeof getMyCompany !== 'function') return null;
  try {
    const result = await getMyCompany(userId);
    if (!result || result.error) return null;
    const data = result.data ?? result;
    if (!data || typeof data !== 'object') return null;
    return data.company && typeof data.company === 'object' ? data.company : data;
  } catch {
    return null;
  }
};

const readBudgetHistory = async () => {
  try {
    const raw = await AsyncStorage.getItem(BUDGET_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === 'object') : [];
  } catch {
    return [];
  }
};

// Salva no histórico local (mais recentes primeiro, limite de 50).
// Nunca lança: falha de histórico não pode quebrar a geração do PDF.
const saveBudgetHistoryEntry = async (entry) => {
  try {
    const current = await readBudgetHistory();
    const next = [entry, ...current.filter((item) => item.id !== entry.id)]
      .slice(0, BUDGET_HISTORY_LIMIT);
    await AsyncStorage.setItem(BUDGET_HISTORY_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
};
const DEFAULT_NEXT_BUDGET_NUMBER = 5;
const DEFAULT_IVA_RATE = '23';
const TOTAL_VALUE_MODES = [
  { id: 'without_iva', label: 'Valor (sem IVA)' },
  { id: 'with_iva', label: 'Valor (com IVA)' },
];
const clean = (value) => String(value ?? '').trim();

const onlyDigits = (value) => String(value ?? '').replace(/\D/g, '');

const padBudgetNumber = (value) => {
  const digits = onlyDigits(value).slice(0, 3);
  return digits ? digits.padStart(3, '0') : '';
};

const parseBudgetNumber = (value) => {
  const parsed = parseInt(onlyDigits(value), 10);
  return Number.isFinite(parsed) ? parsed : 0;
};

const readBudgetSequence = async () => {
  try {
    const raw = await AsyncStorage.getItem(BUDGET_SEQUENCE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const getNextBudgetNumberForYear = async (year) => {
  const sequence = await readBudgetSequence();
  const lastNumber = parseBudgetNumber(sequence[year]);
  const defaultNextNumber = year === currentYear() ? DEFAULT_NEXT_BUDGET_NUMBER : 1;
  const nextNumber = lastNumber > 0 ? lastNumber + 1 : defaultNextNumber;
  return String(Math.min(nextNumber, 999)).padStart(3, '0');
};

const saveLastBudgetNumberForYear = async (year, number) => {
  const parsedNumber = parseBudgetNumber(number);
  if (!year || parsedNumber <= 0) return;

  const sequence = await readBudgetSequence();
  const currentLast = parseBudgetNumber(sequence[year]);
  sequence[year] = String(Math.max(currentLast, parsedNumber)).padStart(3, '0');
  await AsyncStorage.setItem(BUDGET_SEQUENCE_KEY, JSON.stringify(sequence));
};

const formatPostalCode = (value) => {
  const digits = onlyDigits(value).slice(0, 7);
  if (digits.length <= 4) return digits;
  return `${digits.slice(0, 4)}-${digits.slice(4)}`;
};

const formatMoneyInput = (value) => {
  const digits = onlyDigits(value).slice(0, 10);
  if (!digits) return '';
  const cents = digits.padStart(3, '0');
  const integerPart = cents.slice(0, -2).replace(/^0+(?=\d)/, '') || '0';
  const decimalPart = cents.slice(-2);
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${grouped},${decimalPart}`;
};

const formatMoneyValue = (value) => {
  const number = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [integerPart, decimalPart] = number.toFixed(2).split('.');
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${grouped},${decimalPart}`;
};

const parseMoneyValue = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;

  const text = clean(value);
  if (!text) return 0;

  const normalized = text.includes(',')
    ? text.replace(/\./g, '').replace(',', '.')
    : text;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

const moneyValueToCents = (value) => Math.max(0, Math.round(parseMoneyValue(value) * 100));

const moneyInputToCents = (value) => {
  const digits = onlyDigits(value);
  return digits ? parseInt(digits, 10) : 0;
};

const formatMoneyCents = (cents) => formatMoneyValue((Number(cents) || 0) / 100);

const sanitizeDecimalInput = (value) => {
  const normalized = String(value ?? '').replace(/[^\d,.]/g, '').replace(/\./g, ',');
  const [integerPart = '', ...decimalParts] = normalized.split(',');
  const decimalPart = decimalParts.join('').slice(0, 2);
  const integer = integerPart.replace(/\D/g, '').slice(0, 6);
  return decimalParts.length ? `${integer},${decimalPart}` : integer;
};

const formatAreaValue = (value) => {
  const number = parseMoneyValue(value);
  if (!number) return '0';
  return Number.isInteger(number)
    ? String(number)
    : number.toFixed(2).replace(/0+$/, '').replace('.', ',').replace(/,$/, '');
};

const sanitizeIvaRateInput = (value) => {
  const normalized = String(value ?? '').replace(/[^\d,.]/g, '').replace(',', '.');
  const [integerPart = '', decimalPart] = normalized.split('.');
  const sanitizedInteger = integerPart.slice(0, 3);

  if (decimalPart === undefined) return sanitizedInteger;
  return `${sanitizedInteger}.${decimalPart.slice(0, 2)}`;
};

const parseIvaRate = (value) => {
  const parsed = Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

const formatIvaRateLabel = (value) => {
  const rate = parseIvaRate(value);
  return Number.isInteger(rate) ? String(rate) : String(rate).replace('.', ',');
};

const buildAddress = ({ rua, numero, localidade }) =>
  [clean(rua), clean(numero) && `nº ${clean(numero)}`, clean(localidade)]
    .filter(Boolean)
    .join(', ');

export default function CriarOrcamentoScreen({ navigation }) {
  const { colors: themeColors, applyCompanyPalette } = useTheme();
  const { obras } = useObras();
  const { user, company: authCompany } = useAuth();
  const [company, setCompany] = useState(null);
  const [budgetHistory, setBudgetHistory] = useState([]);
  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [selectedLayout, setSelectedLayout] = useState(null);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [notesModalVisible, setNotesModalVisible] = useState(false);
  const [obraSuggestionsVisible, setObraSuggestionsVisible] = useState(false);

  const [numero, setNumero] = useState('');
  const [ano, setAno] = useState(currentYear());
  const [data, setData] = useState(todayPT());
  const [clienteNome, setClienteNome] = useState('');
  const [rua, setRua] = useState('');
  const [numeroPorta, setNumeroPorta] = useState('');
  const [localidade, setLocalidade] = useState('');
  const [clienteEndereco, setClienteEndereco] = useState('');
  const [clientePostal, setClientePostal] = useState('');
  const [trabalhos, setTrabalhos] = useState([newItem('1')]);
  const [ferramentas, setFerramentas] = useState([newItem('1')]);
  const [selectedObraId, setSelectedObraId] = useState(null);
  const [maoDeObra, setMaoDeObra] = useState('');
  const [manualMaterials, setManualMaterials] = useState([]);
  const [squareMeterValues, setSquareMeterValues] = useState([]);
  const [deslocamento, setDeslocamento] = useState('');
  const [ivaRate, setIvaRate] = useState(DEFAULT_IVA_RATE);
  const [totalValueMode, setTotalValueMode] = useState('without_iva');
  const [prazoNum, setPrazoNum] = useState('7');
  const [prazoUnit, setPrazoUnit] = useState('Dias');
  const [garantiaNum, setGarantiaNum] = useState('2');
  const [garantiaUnit, setGarantiaUnit] = useState('Anos');
  const [pagamento, setPagamento] = useState(
    '50% na adjudicação da proposta e 50% no final dos trabalhos.'
  );
  const [notas, setNotas] = useState(
    'O presente orçamento inclui todas as peças/materiais e mão de obra necessários para a execução dos trabalhos descritos.\n' +
    'Qualquer trabalho adicional será previamente orçamentado e aprovado pelo cliente.\n' +
    'Este orçamento é válido por 30 dias.'
  );

  const budgetModules = useMemo(() => resolveBudgetModules(company), [company]);
  const terms = getBranchTerms(company || authCompany);
  const isWorkshop = terms.isWorkshop;
  const showAreaM2 = budgetModules.area_m2 !== false;
  const showMaterials = budgetModules.materiais !== false || budgetModules.produtos === true;
  const showLabor = budgetModules.mao_de_obra !== false;
  const showWarranty = budgetModules.garantia !== false;
  const showDisplacement = budgetModules.deslocamento === true;
  const showStages = budgetModules.etapas === true;

  const obraOptions = useMemo(
    () => (obras ?? [])
      .filter((obra) => clean(obra?.name))
      .map((obra) => ({
        id: obra.id,
        name: clean(obra.name),
        client: clean(obra.client),
        totalAreaM2: obra.totalAreaM2 ?? '',
        materialsTotalCents: (obra.materials ?? []).reduce(
          (sum, material) => sum + moneyValueToCents(material?.totalCost),
          0
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-PT')),
    [obras]
  );

  const selectedObra = useMemo(
    () => obraOptions.find((obra) => obra.id === selectedObraId) || null,
    [obraOptions, selectedObraId]
  );

  const obraMaterialsTotalCents = selectedObra?.materialsTotalCents ?? 0;
  const calculatedManualMaterials = manualMaterials.map((item) => {
    const quantidade = parseMoneyValue(item.quantidade);
    const valorUnitarioCents = moneyInputToCents(item.valorUnitario);
    return {
      ...item,
      quantidadeNumero: quantidade,
      valorUnitarioCents,
      totalCents: Math.round(quantidade * valorUnitarioCents),
    };
  });
  // Seções ocultas por módulo mantêm os valores digitados no estado, mas
  // não entram no cálculo nem no PDF enquanto estiverem ocultas.
  const validManualMaterials = showMaterials
    ? calculatedManualMaterials.filter(
      (item) => clean(item.descricao) && item.quantidadeNumero > 0 && item.valorUnitarioCents > 0
    )
    : [];
  const manualMaterialsTotalCents = validManualMaterials.reduce(
    (sum, item) => sum + item.totalCents,
    0
  );
  const materialsTotalCents = showMaterials ? obraMaterialsTotalCents + manualMaterialsTotalCents : 0;
  const laborTotalCents = showLabor ? moneyInputToCents(maoDeObra) : 0;
  const displacementTotalCents = showDisplacement ? moneyInputToCents(deslocamento) : 0;
  const calculatedSquareMeterValues = squareMeterValues.map((item) => {
    const areaNotDemarcated = item.areaMode === 'undemarcated';
    const area = parseMoneyValue(item.areaM2);
    const priceCents = moneyInputToCents(item.precoM2);
    return {
      ...item,
      areaNotDemarcated,
      area,
      priceCents,
      totalCents: areaNotDemarcated ? 0 : Math.round(area * priceCents),
      rateCents: areaNotDemarcated ? priceCents : 0,
    };
  });
  const validSquareMeterValues = showAreaM2
    ? calculatedSquareMeterValues.filter(
      (item) => item.priceCents > 0 && (item.areaNotDemarcated || item.area > 0)
    )
    : [];
  const squareMeterValuesTotalCents = validSquareMeterValues.reduce(
    (sum, item) => sum + item.totalCents,
    0
  );
  const squareMeterRateTotalCents = validSquareMeterValues.reduce(
    (sum, item) => sum + item.rateCents,
    0
  );
  const subtotalWithoutIvaCents = materialsTotalCents + laborTotalCents + displacementTotalCents + squareMeterValuesTotalCents;
  const totalWithIvaCents = Math.round(subtotalWithoutIvaCents * (1 + parseIvaRate(ivaRate) / 100));
  const squareMeterRateTotalWithIvaCents = Math.round(
    squareMeterRateTotalCents * (1 + parseIvaRate(ivaRate) / 100)
  );
  const totalIsSquareMeterRate = subtotalWithoutIvaCents === 0 && squareMeterRateTotalCents > 0;
  const squareMeterRateDisplayLines = validSquareMeterValues
    .filter((item) => item.areaNotDemarcated)
    .map((item) => {
      const valueCents = totalValueMode === 'with_iva'
        ? Math.round(item.rateCents * (1 + parseIvaRate(ivaRate) / 100))
        : item.rateCents;
      return `${formatMoneyCents(valueCents)} €/m²`;
    });
  const selectedTotalCents = totalValueMode === 'with_iva'
    ? (totalIsSquareMeterRate ? squareMeterRateTotalWithIvaCents : totalWithIvaCents)
    : (totalIsSquareMeterRate ? squareMeterRateTotalCents : subtotalWithoutIvaCents);
  const valorTotal = totalIsSquareMeterRate
    ? squareMeterRateDisplayLines.join('\n')
    : formatMoneyCents(selectedTotalCents);
  const totalLabel = totalIsSquareMeterRate
    ? (totalValueMode === 'with_iva'
      ? `Valor por m² (com IVA ${formatIvaRateLabel(ivaRate)}%)`
      : 'Valor por m² (sem IVA)')
    : (totalValueMode === 'with_iva'
      ? `Valor (com IVA ${formatIvaRateLabel(ivaRate)}%)`
      : 'Valor (sem IVA)');
  const totalCurrencyLabel = totalIsSquareMeterRate ? '' : 'EUR';

  const filteredObraOptions = useMemo(() => {
    const query = clean(clienteNome).toLowerCase();
    const options = query
      ? obraOptions.filter((obra) => obra.name.toLowerCase().includes(query))
      : obraOptions;

    return options.slice(0, 8);
  }, [clienteNome, obraOptions]);

  useEffect(() => {
    let mounted = true;

    async function loadNextBudgetNumber() {
      const nextNumber = await getNextBudgetNumberForYear(ano || currentYear());
      if (mounted) setNumero(nextNumber);
    }

    loadNextBudgetNumber();
    return () => {
      mounted = false;
    };
  }, [ano]);

  useEffect(() => {
    let mounted = true;

    async function loadCompany() {
      const loadedCompany = await fetchCompanyForUser(user?.id);
      if (mounted) {
        setCompany(loadedCompany);
        applyCompanyPalette(loadedCompany);
      }
    }

    loadCompany();
    return () => {
      mounted = false;
    };
  }, [user?.id, applyCompanyPalette]);

  useEffect(() => {
    let mounted = true;

    async function loadHistory() {
      const history = await readBudgetHistory();
      if (mounted) setBudgetHistory(history);
    }

    loadHistory();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (budgetModalVisible || addressModalVisible || notesModalVisible || historyModalVisible) {
        event.preventDefault();
        setBudgetModalVisible(false);
        setAddressModalVisible(false);
        setNotesModalVisible(false);
        setHistoryModalVisible(false);
        return;
      }

      if (!selectedLayout) return;

      event.preventDefault();
      setSelectedLayout(null);
    });

    return unsubscribe;
  }, [addressModalVisible, budgetModalVisible, historyModalVisible, navigation, notesModalVisible, selectedLayout]);

  const addItem = () => {
    if (trabalhos.length >= 12) return;
    setTrabalhos((prev) => [...prev, newItem(Date.now().toString())]);
  };

  const removeItem = (id) => {
    if (trabalhos.length <= 1) return;
    setTrabalhos((prev) => prev.filter((t) => t.id !== id));
  };

  const updateItem = (id, value) => {
    setTrabalhos((prev) => prev.map((t) => (t.id === id ? { ...t, descricao: value } : t)));
  };

  const addTool = () => {
    if (ferramentas.length >= 12) return;
    setFerramentas((prev) => [...prev, newItem(Date.now().toString())]);
  };

  const removeTool = (id) => {
    if (ferramentas.length <= 1) return;
    setFerramentas((prev) => prev.filter((t) => t.id !== id));
  };

  const updateTool = (id, value) => {
    setFerramentas((prev) => prev.map((t) => (t.id === id ? { ...t, descricao: value } : t)));
  };

  const updateBudgetNumber = (value) => {
    setNumero(onlyDigits(value).slice(0, 3));
  };

  const normalizeBudgetNumber = () => {
    setNumero((prev) => padBudgetNumber(prev));
  };

  const saveAddress = () => {
    setClienteEndereco(buildAddress({ rua, numero: numeroPorta, localidade }));
    setAddressModalVisible(false);
  };

  const updateClienteNome = (value) => {
    setClienteNome(value);
    setObraSuggestionsVisible(true);
    setSelectedObraId(null);
  };

  const selectObraForBudget = (obra) => {
    setSelectedObraId(obra.id);
    setClienteNome(obra.name);
    setObraSuggestionsVisible(false);
  };

  const updateMaoDeObra = (value) => setMaoDeObra(formatMoneyInput(value));

  const addManualMaterial = () => {
    if (manualMaterials.length >= 12) return;
    setManualMaterials((prev) => [...prev, newManualMaterial(Date.now().toString())]);
  };

  const removeManualMaterial = (id) => {
    setManualMaterials((prev) => prev.filter((item) => item.id !== id));
  };

  const updateManualMaterial = (id, field, value) => {
    setManualMaterials((prev) => prev.map((item) => (
      item.id === id ? { ...item, [field]: value } : item
    )));
  };

  const addSquareMeterValue = () => {
    if (squareMeterValues.length >= 12) return;
    const defaultArea = selectedObra?.totalAreaM2 ? formatAreaValue(selectedObra.totalAreaM2) : '';
    setSquareMeterValues((prev) => [...prev, newSquareMeterValue(Date.now().toString(), defaultArea)]);
  };

  const removeSquareMeterValue = (id) => {
    setSquareMeterValues((prev) => prev.filter((item) => item.id !== id));
  };

  const updateSquareMeterValue = (id, field, value) => {
    setSquareMeterValues((prev) => prev.map((item) => (
      item.id === id ? { ...item, [field]: value } : item
    )));
  };

  const openBudgetHistory = async () => {
    setBudgetHistory(await readBudgetHistory());
    setHistoryModalVisible(true);
  };

  const removeBudgetHistoryEntry = async (entryId) => {
    const next = budgetHistory.filter((item) => item.id !== entryId);
    setBudgetHistory(next);
    try {
      await AsyncStorage.setItem(BUDGET_HISTORY_KEY, JSON.stringify(next));
    } catch {
      // Histórico é apenas local/conveniência; ignorar falha de escrita.
    }
  };

  // Reabre um orçamento do histórico preenchendo os campos principais.
  // Número e data salvos são mantidos para o usuário revisar/ajustar.
  const applyBudgetHistoryEntry = (entry) => {
    if (!entry) return;
    const stamp = Date.now().toString();
    const toItems = (values) => {
      const items = (Array.isArray(values) ? values : [])
        .map((value) => clean(typeof value === 'string' ? value : value?.descricao))
        .slice(0, 12)
        .map((descricao, index) => ({ id: `history-${stamp}-${index}`, descricao }));
      return items.length ? items : [newItem('1')];
    };

    setNumero(clean(entry.numero) || numero);
    setAno(clean(entry.ano) || ano);
    setData(clean(entry.data) || data);
    setClienteNome(clean(entry.clienteNome ?? entry.cliente));
    setRua(clean(entry.rua));
    setNumeroPorta(clean(entry.numeroPorta));
    setLocalidade(clean(entry.localidade));
    setClienteEndereco(clean(entry.clienteEndereco));
    setClientePostal(clean(entry.clientePostal));
    setTrabalhos(toItems(entry.trabalhos ?? entry.itens));
    setFerramentas(toItems(entry.ferramentas));
    setSelectedObraId(entry.selectedObraId ?? null);
    setMaoDeObra(clean(entry.maoDeObra));
    setDeslocamento(clean(entry.deslocamento));
    setManualMaterials(
      (Array.isArray(entry.manualMaterials) ? entry.manualMaterials : [])
        .slice(0, 12)
        .map((item, index) => ({
          id: `history-material-${stamp}-${index}`,
          descricao: clean(item?.descricao),
          quantidade: clean(item?.quantidade) || '1',
          unidade: clean(item?.unidade) || 'un',
          valorUnitario: clean(item?.valorUnitario),
        }))
    );
    setSquareMeterValues(
      (Array.isArray(entry.squareMeterValues) ? entry.squareMeterValues : [])
        .slice(0, 12)
        .map((item, index) => ({
          id: `history-m2-${stamp}-${index}`,
          descricao: clean(item?.descricao),
          areaMode: item?.areaMode === 'undemarcated' ? 'undemarcated' : 'defined',
          areaM2: clean(item?.areaM2),
          precoM2: clean(item?.precoM2),
        }))
    );
    setIvaRate(clean(entry.ivaRate) || DEFAULT_IVA_RATE);
    setTotalValueMode(entry.totalValueMode === 'with_iva' ? 'with_iva' : 'without_iva');
    setPrazoNum(clean(entry.prazoNum) || '7');
    setPrazoUnit(UNITS.includes(entry.prazoUnit) ? entry.prazoUnit : 'Dias');
    setGarantiaNum(clean(entry.garantiaNum) || '2');
    setGarantiaUnit(WARRANTY_UNITS.includes(entry.garantiaUnit) ? entry.garantiaUnit : 'Anos');
    if (clean(entry.pagamento)) setPagamento(clean(entry.pagamento).slice(0, PAGAMENTO_MAX));
    if (clean(entry.notas)) setNotas(clean(entry.notas).slice(0, NOTAS_MAX));
    setObraSuggestionsVisible(false);
    setHistoryModalVisible(false);
    setSelectedLayout(
      BUDGET_LAYOUTS.some((layout) => layout.id === entry.layout) ? entry.layout : 'modern'
    );
  };

  // Validacoes partilhadas pela previa e pelo gerar/partilhar.
  const validateBudgetForm = () => {
    if (!clienteNome.trim()) {
      Alert.alert('Campo obrigatório', 'Por favor preencha o nome do cliente.');
      return false;
    }

    const incompleteManualMaterial = showMaterials && calculatedManualMaterials.find((item) => (
      clean(item.descricao) || clean(item.valorUnitario)
        || (clean(item.quantidade) && clean(item.quantidade) !== '1')
        || (clean(item.unidade) && clean(item.unidade) !== 'un')
    ) && (!clean(item.descricao) || item.quantidadeNumero <= 0 || item.valorUnitarioCents <= 0));

    if (incompleteManualMaterial) {
      Alert.alert(
        `${terms.material} incomplet${isWorkshop ? 'a' : 'o'}`,
        `Preencha a descrição, a quantidade e o valor unitário de cada ${terms.materialLower} adicionad${isWorkshop ? 'a' : 'o'}.`
      );
      return false;
    }

    const incompleteSquareMeterValue = showAreaM2 && calculatedSquareMeterValues.find((item) => (
      clean(item.descricao) || clean(item.areaM2) || clean(item.precoM2)
    ) && (item.priceCents <= 0 || (!item.areaNotDemarcated && item.area <= 0)));

    if (incompleteSquareMeterValue) {
      Alert.alert(
        'Valor por m² incompleto',
        'Preencha o preço por m² e, quando a área estiver definida, informe também a metragem.'
      );
      return false;
    }

    return true;
  };

  // Monta o formulario/documento atual sem gerar ficheiro nem partilhar.
  const buildBudgetForm = async () => {
      const valueBreakdownLines = [
        obraMaterialsTotalCents > 0 && {
          label: terms.materials,
          detail: selectedObra ? selectedObra.name : '',
          total: formatMoneyCents(obraMaterialsTotalCents),
        },
        ...validManualMaterials.map((item) => ({
          label: clean(item.descricao),
          detail: `${formatAreaValue(item.quantidade)} ${clean(item.unidade) || 'un'} × ${formatMoneyCents(item.valorUnitarioCents)} €`,
          total: formatMoneyCents(item.totalCents),
        })),
        laborTotalCents > 0 && {
          label: 'Mão de obra',
          detail: '',
          total: formatMoneyCents(laborTotalCents),
        },
        displacementTotalCents > 0 && {
          label: 'Deslocamento',
          detail: '',
          total: formatMoneyCents(displacementTotalCents),
        },
        ...validSquareMeterValues.map((item, index) => ({
          label: clean(item.descricao) || `Serviço por m² ${index + 1}`,
          detail: item.areaNotDemarcated
            ? 'Área não demarcada'
            : `${formatAreaValue(item.areaM2)} m² × ${formatMoneyCents(item.priceCents)} €/m²`,
          total: formatMoneyCents(item.areaNotDemarcated ? item.rateCents : item.totalCents),
          unit: item.areaNotDemarcated ? 'm²' : null,
        })),
        totalValueMode === 'with_iva' && subtotalWithoutIvaCents > 0 && {
          label: `IVA ${formatIvaRateLabel(ivaRate)}%`,
          detail: 'Aplicado ao subtotal',
          total: formatMoneyCents(totalWithIvaCents - subtotalWithoutIvaCents),
        },
        totalValueMode === 'with_iva' && totalIsSquareMeterRate && {
          label: `IVA ${formatIvaRateLabel(ivaRate)}%`,
          detail: 'Aplicado ao valor por m²',
          total: formatMoneyCents(squareMeterRateTotalWithIvaCents - squareMeterRateTotalCents),
          unit: 'm²',
        },
      ].filter(Boolean);

      const companyForPdf = company || await fetchCompanyForUser(user?.id);
      if (companyForPdf && !company) setCompany(companyForPdf);

      const form = {
        company: companyForPdf || undefined,
        // Paleta atual do app/empresa: o PDF usa as mesmas cores.
        palette: {
          primary: themeColors.primary,
          secondary: themeColors.secondary,
          accent: themeColors.accent,
          primarySoft: themeColors.primarySoft,
          background: themeColors.background,
        },
        numero,
        ano,
        data,
        clienteNome,
        clienteEndereco,
        clientePostal,
        trabalhos,
        ferramentas: isWorkshop ? [] : ferramentas,
        hideTools: isWorkshop,
        materialsLabel: terms.materials,
        valueBreakdownLines,
        valorTotal,
        totalLabel,
        totalUnit: null,
        prazo: `${prazoNum || '0'} ${prazoUnit}`,
        garantia: showWarranty ? `${garantiaNum || '0'} ${garantiaUnit}` : '',
        pagamento,
        notas,
      };
      return form;
  };

  // Previa: mostra o mesmo HTML que gera o PDF, sem gerar ficheiro,
  // sem partilhar, sem gravar historico e sem avancar a numeracao.
  const verPrevia = async () => {
    if (!validateBudgetForm()) return;
    setPreviewLoading(true);
    try {
      const form = await buildBudgetForm();
      const html = await buildBudgetHtmlForLayout(selectedLayout, form);
      setPreviewHtml(html);
      setPreviewVisible(true);
    } catch (e) {
      console.error(e);
      Alert.alert('Erro', 'Não foi possível mostrar a prévia. Tente novamente.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const gerarPDF = async () => {
    if (!validateBudgetForm()) return;
    setGenerating(true);
    try {
      const form = await buildBudgetForm();
      const uri = await generateBudgetPdfForLayout(selectedLayout, form);

      const historyEntry = {
        id: `${Date.now()}`,
        createdAt: new Date().toISOString(),
        numero,
        ano,
        data,
        cliente: clienteNome,
        clienteNome,
        clienteEndereco,
        clientePostal,
        rua,
        numeroPorta,
        localidade,
        obraNome: selectedObra?.name || '',
        selectedObraId,
        layout: selectedLayout,
        total: valorTotal,
        totalLabel,
        itens: trabalhos.map((item) => clean(item.descricao)).filter(Boolean),
        trabalhos: trabalhos.map((item) => clean(item.descricao)),
        ferramentas: isWorkshop ? [] : ferramentas.map((item) => clean(item.descricao)),
        materiaisManuais: validManualMaterials.map((item) => ({
          descricao: clean(item.descricao),
          quantidade: clean(item.quantidade),
          unidade: clean(item.unidade),
          valorUnitario: clean(item.valorUnitario),
          total: formatMoneyCents(item.totalCents),
        })),
        manualMaterials,
        maoDeObra,
        deslocamento,
        servicosM2: validSquareMeterValues.map((item) => ({
          descricao: clean(item.descricao),
          areaM2: clean(item.areaM2),
          precoM2: clean(item.precoM2),
          areaMode: item.areaMode,
        })),
        squareMeterValues,
        ivaRate,
        totalValueMode,
        prazoNum,
        prazoUnit,
        garantiaNum,
        garantiaUnit,
        pagamento,
        notas,
      };
      const updatedHistory = await saveBudgetHistoryEntry(historyEntry);
      if (updatedHistory) setBudgetHistory(updatedHistory);

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Partilhar Orçamento',
          UTI: 'com.adobe.pdf',
        });
      } else {
        Alert.alert('PDF gerado', `Ficheiro guardado em:\n${uri}`);
      }

      await saveLastBudgetNumberForYear(ano || currentYear(), numero);
      const nextNumber = await getNextBudgetNumberForYear(ano || currentYear());
      setNumero(nextNumber);
    } catch (e) {
      console.error(e);
      const details = clean(e?.message || e?.toString?.());
      Alert.alert(
        'Erro',
        details
          ? `Não foi possível gerar o PDF.\n\nDetalhe: ${details}`
          : 'Não foi possível gerar o PDF. Tente novamente.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const historyButton = (
    <TouchableOpacity
      style={s.historyBtn}
      onPress={openBudgetHistory}
      activeOpacity={0.75}
    >
      <Ionicons name="time-outline" size={18} color={themeColors.primary} />
      <Text style={s.historyBtnText}>
        Orçamentos recentes (neste aparelho){budgetHistory.length ? ` · ${budgetHistory.length}` : ''}
      </Text>
    </TouchableOpacity>
  );

  const historyModal = (
    <Modal
      visible={historyModalVisible}
      transparent
      animationType="slide"
      onRequestClose={() => setHistoryModalVisible(false)}
    >
      <View style={s.modalBackdrop}>
        <View style={[s.modalCard, s.historyModalCard]}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>Orçamentos recentes</Text>
            <TouchableOpacity
              onPress={() => setHistoryModalVisible(false)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close-outline" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <Text style={s.historyHint}>
            Guardados apenas neste aparelho. Toque num orçamento para preencher os campos novamente.
          </Text>
          {budgetHistory.length ? (
            <FlatList
              data={budgetHistory}
              keyExtractor={(item) => String(item.id)}
              style={s.historyList}
              renderItem={({ item }) => (
                <View style={s.historyItem}>
                  <TouchableOpacity
                    style={s.historyItemMain}
                    onPress={() => applyBudgetHistoryEntry(item)}
                    activeOpacity={0.75}
                  >
                    <Text style={s.historyItemTitle} numberOfLines={1}>
                      {clean(item.clienteNome ?? item.cliente) || 'Cliente sem nome'}
                    </Text>
                    <Text style={s.historyItemSubtitle} numberOfLines={2}>
                      {[
                        item.numero ? `Nº ${item.numero}/${item.ano || ''}` : '',
                        clean(item.data),
                        clean(item.obraNome),
                      ].filter(Boolean).join(' · ')}
                    </Text>
                    {clean(item.total) ? (
                      <Text style={s.historyItemTotal}>
                        {clean(item.totalLabel) ? `${clean(item.totalLabel)}: ` : ''}
                        {clean(item.total)} EUR
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => removeBudgetHistoryEntry(item.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={s.historyRemoveBtn}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              )}
            />
          ) : (
            <Text style={s.historyEmpty}>
              Ainda não há orçamentos guardados neste aparelho. Gere um PDF e ele aparece aqui.
            </Text>
          )}
        </View>
      </View>
    </Modal>
  );

  if (!selectedLayout) {
    return (
      <SafeAreaView style={[s.safe, { backgroundColor: themeColors.background }]} edges={['bottom']}>
        <ScrollView style={s.scroll} contentContainerStyle={s.layoutContent}>
          <Text style={s.layoutTitle}>Escolha o layout do orçamento</Text>
          <Text style={s.layoutSubtitle}>
            Selecione o modelo que melhor combina com este cliente e tipo de {terms.workLower}.
          </Text>

          <View style={s.layoutGrid}>
            {BUDGET_LAYOUTS.map((layout) => (
              <TouchableOpacity
                key={layout.id}
                style={s.layoutCard}
                onPress={() => setSelectedLayout(layout.id)}
                activeOpacity={0.82}
              >
                <View style={s.layoutPreview}>
                  <View style={[s.previewHeader, { backgroundColor: themeColors.primary }]} />
                  <View style={s.previewBody}>
                    <View style={[s.previewLine, { width: '58%', backgroundColor: themeColors.accent }]} />
                    <View style={s.previewSplit}>
                      <View style={s.previewColumn}>
                        <View style={[s.previewLine, { width: '90%' }]} />
                        <View style={[s.previewLine, { width: '76%' }]} />
                        <View style={[s.previewLine, { width: '84%' }]} />
                      </View>
                      <View style={[s.previewTotal, { backgroundColor: themeColors.secondary }]} />
                    </View>
                    <View style={[s.previewLine, { width: '96%' }]} />
                    <View style={[s.previewLine, { width: '70%' }]} />
                  </View>
                </View>
                <Text style={s.layoutCardTitle}>{layout.title}</Text>
                <Text style={s.layoutCardDescription}>{layout.description}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {historyButton}
        </ScrollView>
        {historyModal}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: themeColors.background }]} edges={['bottom']}>
      <KeyboardAwareScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
      >
        <View style={s.selectedLayoutBar}>
          <View>
            <Text style={s.selectedLayoutLabel}>Layout selecionado</Text>
            <Text style={s.selectedLayoutTitle}>
              {BUDGET_LAYOUTS.find((layout) => layout.id === selectedLayout)?.title}
            </Text>
          </View>
          <TouchableOpacity
            style={s.changeLayoutBtn}
            onPress={() => setSelectedLayout(null)}
            activeOpacity={0.75}
          >
            <Ionicons name="albums-outline" size={16} color={themeColors.primary} />
            <Text style={[s.changeLayoutText, { color: themeColors.primary }]}>Alterar</Text>
          </TouchableOpacity>
        </View>
        <View style={s.section}>
          <Text style={[s.sectionTitle, { color: themeColors.primary }]}>Informações do Orçamento</Text>

          <View style={s.row}>
            <View style={[s.field, s.budgetNumberField]}>
              <Text style={s.label}>Orçamento Nº</Text>
              <View style={s.numberRow}>
                <View style={[s.input, s.budgetNumberInputWrap]}>
                  <TextInput
                    style={s.budgetNumberInput}
                    value={numero}
                    onChangeText={updateBudgetNumber}
                    onBlur={normalizeBudgetNumber}
                    keyboardType="numeric"
                    maxLength={3}
                    placeholder="001"
                    placeholderTextColor={PLACEHOLDER_COLOR}
                  />
                  <TouchableOpacity
                    style={s.budgetPickerBtn}
                    onPress={() => setBudgetModalVisible(true)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="chevron-down-outline" size={16} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>
                <Text style={s.slash}>/</Text>
                <TextInput
                  style={[s.input, s.yearInput]}
                  value={ano}
                  onChangeText={setAno}
                  keyboardType="numeric"
                  maxLength={4}
                />
              </View>
            </View>

            <View style={[s.field, { flex: 2 }]}>
              <Text style={s.label}>Data</Text>
              <TextInput
                style={s.input}
                value={data}
                onChangeText={setData}
                placeholder="01 de Maio de 2026"
                placeholderTextColor={PLACEHOLDER_COLOR}
                maxLength={30}
              />
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={[s.sectionTitle, { color: themeColors.primary }]}>Cliente</Text>

          <View style={s.field}>
            <Text style={s.label}>Nome / Empresa *</Text>
            <TextInput
              style={s.input}
              value={clienteNome}
              onChangeText={updateClienteNome}
              onFocus={() => setObraSuggestionsVisible(true)}
              placeholder="Nome do cliente ou empresa"
              placeholderTextColor={PLACEHOLDER_COLOR}
              maxLength={50}
            />
            {obraSuggestionsVisible && filteredObraOptions.length > 0 ? (
              <View style={s.obraSuggestions}>
                {filteredObraOptions.map((obra) => (
                  <TouchableOpacity
                    key={obra.id}
                    style={s.obraSuggestionItem}
                    onPress={() => selectObraForBudget(obra)}
                    activeOpacity={0.75}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.obraSuggestionTitle} numberOfLines={1}>
                        {obra.name}
                      </Text>
                      {obra.client ? (
                        <Text style={s.obraSuggestionSubtitle} numberOfLines={1}>
                          {obra.client}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={s.obraSuggestionValue}>
                      {formatMoneyCents(obra.materialsTotalCents)} EUR
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>

          <View style={s.field}>
            <Text style={s.label}>Endereço</Text>
            <TouchableOpacity
              style={[s.input, s.touchInput]}
              onPress={() => setAddressModalVisible(true)}
              activeOpacity={0.75}
            >
              <Text style={[s.touchInputText, !clienteEndereco && s.placeholderText]}>
                {clienteEndereco || 'Rua, número, localidade'}
              </Text>
              <Ionicons name="create-outline" size={18} color={themeColors.primary} />
            </TouchableOpacity>
          </View>

          <View style={s.field}>
            <Text style={s.label}>Código Postal / Cidade</Text>
            <TextInput
              style={s.input}
              value={clientePostal}
              onChangeText={(v) => setClientePostal(formatPostalCode(v))}
              placeholder="0000-000"
              placeholderTextColor={PLACEHOLDER_COLOR}
              keyboardType="numeric"
              maxLength={8}
            />
          </View>
        </View>

        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={[s.sectionTitle, { color: themeColors.primary }]}>{showStages ? 'Etapas / Descrição dos Trabalhos' : 'Descrição dos Trabalhos'}</Text>
            <Text style={s.sectionCount}>{trabalhos.length}/12</Text>
          </View>

          {trabalhos.map((item, i) => (
            <View key={item.id} style={s.itemRow}>
              <View style={[s.itemNum, { backgroundColor: themeColors.accent }]}>
                <Text style={[s.itemNumText, { color: themeColors.onAccent }]}>{i + 1}</Text>
              </View>
              <TextInput
                style={[s.input, s.itemInput]}
                value={item.descricao}
                onChangeText={(v) => updateItem(item.id, v)}
                placeholder={`Trabalho ${i + 1}...`}
                placeholderTextColor={PLACEHOLDER_COLOR}
                multiline
                maxLength={75}
              />
              {trabalhos.length > 1 && (
                <TouchableOpacity
                  onPress={() => removeItem(item.id)}
                  style={s.removeBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle-outline" size={20} color={colors.danger} />
                </TouchableOpacity>
              )}
            </View>
          ))}

          {trabalhos.length < 12 && (
            <TouchableOpacity style={s.addBtn} onPress={addItem} activeOpacity={0.7}>
              <Ionicons name="add-circle-outline" size={18} color={themeColors.primary} />
              <Text style={[s.addBtnText, { color: themeColors.primary }]}>Adicionar trabalho</Text>
            </TouchableOpacity>
          )}
        </View>

        {!isWorkshop ? (
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={[s.sectionTitle, { color: themeColors.primary }]}>Ferramentas</Text>
            <Text style={s.sectionCount}>{ferramentas.length}/12</Text>
          </View>

          {ferramentas.map((item, i) => (
            <View key={item.id} style={s.itemRow}>
              <View style={[s.itemNum, { backgroundColor: themeColors.accent }]}>
                <Text style={[s.itemNumText, { color: themeColors.onAccent }]}>{i + 1}</Text>
              </View>
              <TextInput
                style={[s.input, s.itemInput]}
                value={item.descricao}
                onChangeText={(v) => updateTool(item.id, v)}
                placeholder={`Ferramenta ${i + 1}...`}
                placeholderTextColor={PLACEHOLDER_COLOR}
                multiline
                maxLength={75}
              />
              {ferramentas.length > 1 && (
                <TouchableOpacity
                  onPress={() => removeTool(item.id)}
                  style={s.removeBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle-outline" size={20} color={colors.danger} />
                </TouchableOpacity>
              )}
            </View>
          ))}

          {ferramentas.length < 12 && (
            <TouchableOpacity style={s.addBtn} onPress={addTool} activeOpacity={0.7}>
              <Ionicons name="add-circle-outline" size={18} color={themeColors.primary} />
              <Text style={[s.addBtnText, { color: themeColors.primary }]}>Adicionar ferramenta</Text>
            </TouchableOpacity>
          )}
        </View>
        ) : null}

        <View style={s.section}>
          <Text style={[s.sectionTitle, { color: themeColors.primary }]}>Valores</Text>
          {showMaterials ? (
          <View style={s.squareMeterBlock}>
            <View style={s.sectionHeader}>
              <Text style={[s.sectionTitle, { color: themeColors.primary }]}>{isWorkshop ? 'Peças' : budgetModules.produtos === true && budgetModules.materiais === false ? 'Produtos' : 'Materiais'}</Text>
              <Text style={s.sectionCount}>{manualMaterials.length}/12</Text>
            </View>

            {selectedObra ? (
              <View style={s.field}>
                <Text style={s.label}>{terms.materials} {isWorkshop ? 'do serviço' : 'da obra'} {selectedObra.name}</Text>
                <View style={s.currencyRow}>
                  <View style={[s.input, s.readOnlyMoneyInput]}>
                    <Text style={s.readOnlyMoneyText}>{formatMoneyCents(obraMaterialsTotalCents)}</Text>
                  </View>
                  <Text style={[s.currency, { color: themeColors.primary }]}>EUR</Text>
                </View>
              </View>
            ) : null}

            {manualMaterials.map((item, index) => {
              const calculated = calculatedManualMaterials.find((value) => value.id === item.id);
              return (
                <View key={item.id} style={s.squareMeterCard}>
                  <View style={s.squareMeterHeader}>
                    <Text style={s.squareMeterTitle}>{terms.material} {index + 1}</Text>
                    <TouchableOpacity
                      onPress={() => removeManualMaterial(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close-circle-outline" size={20} color={colors.danger} />
                    </TouchableOpacity>
                  </View>

                  <TextInput
                    style={[s.input, s.squareMeterDescription]}
                    value={item.descricao}
                    onChangeText={(value) => updateManualMaterial(item.id, 'descricao', value)}
                    placeholder={isWorkshop ? 'Ex.: Pastilha de freio dianteira' : 'Ex.: Resina epóxi 20 kg'}
                    placeholderTextColor={PLACEHOLDER_COLOR}
                    maxLength={60}
                  />

                  {/* Quantidade + Unidade numa linha; Valor unitário
                      largo na linha de baixo para caber 2.500,00
                      (e valores maiores) sem esconder dígitos. */}
                  <View style={s.squareMeterInputsRow}>
                    <View style={s.materialQtyGroup}>
                      <Text style={s.label}>Quantidade</Text>
                      <TextInput
                        style={[s.input, s.squareMeterNumberInput]}
                        value={item.quantidade}
                        onChangeText={(value) => updateManualMaterial(item.id, 'quantidade', sanitizeDecimalInput(value))}
                        placeholder="preencher"
                        placeholderTextColor={PLACEHOLDER_COLOR}
                        keyboardType="numeric"
                        maxLength={9}
                      />
                    </View>

                    <View style={s.materialUnitGroup}>
                      <Text style={s.label}>Unidade</Text>
                      <TextInput
                        style={[s.input, s.squareMeterNumberInput]}
                        value={item.unidade}
                        onChangeText={(value) => updateManualMaterial(item.id, 'unidade', value)}
                        placeholder="un"
                        placeholderTextColor={PLACEHOLDER_COLOR}
                        maxLength={12}
                      />
                    </View>

                  </View>

                  <View style={s.materialValueGroup}>
                    <Text style={s.label}>Valor unitário</Text>
                    <View style={s.currencyRow}>
                      <TextInput
                        style={[s.input, s.moneyInputWide]}
                        value={item.valorUnitario}
                        onChangeText={(value) => updateManualMaterial(item.id, 'valorUnitario', formatMoneyInput(value))}
                        placeholder="preencher"
                        placeholderTextColor={PLACEHOLDER_COLOR}
                        keyboardType="numeric"
                        maxLength={12}
                      />
                      <Text style={[s.currency, { color: themeColors.primary }]}>EUR</Text>
                    </View>
                  </View>

                  <Text style={[s.squareMeterSubtotal, { color: themeColors.primary }]}>
                    Subtotal: {formatMoneyCents(calculated?.totalCents ?? 0)} EUR
                  </Text>
                </View>
              );
            })}

            {manualMaterials.length < 12 && (
              <TouchableOpacity style={s.addBtn} onPress={addManualMaterial} activeOpacity={0.7}>
                <Ionicons name="add-circle-outline" size={18} color={themeColors.primary} />
                <Text style={[s.addBtnText, { color: themeColors.primary }]}>Adicionar {terms.materialLower}</Text>
              </TouchableOpacity>
            )}

            <View style={s.field}>
              <Text style={s.label}>Total de {terms.materialsLower}</Text>
              <View style={s.currencyRow}>
                <View style={[s.input, s.readOnlyMoneyInput]}>
                  <Text style={s.readOnlyMoneyText}>{formatMoneyCents(materialsTotalCents)}</Text>
                </View>
                <Text style={[s.currency, { color: themeColors.primary }]}>EUR</Text>
              </View>
            </View>
          </View>
          ) : null}

          {showLabor ? (
          <View style={s.field}>
            <Text style={s.label}>Mão de obra</Text>
            <View style={s.currencyRow}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                value={maoDeObra}
                onChangeText={updateMaoDeObra}
                placeholder="750,00"
                placeholderTextColor={PLACEHOLDER_COLOR}
                keyboardType="numeric"
                maxLength={15}
              />
              <Text style={[s.currency, { color: themeColors.primary }]}>EUR</Text>
            </View>
          </View>
          ) : null}

          {showDisplacement ? (
            <View style={s.field}>
              <Text style={s.label}>Deslocamento</Text>
              <View style={s.currencyRow}>
                <TextInput
                  style={[s.input, { flex: 1 }]}
                  value={deslocamento}
                  onChangeText={(value) => setDeslocamento(formatMoneyInput(value))}
                  placeholder="0,00"
                  placeholderTextColor={PLACEHOLDER_COLOR}
                  keyboardType="numeric"
                  maxLength={15}
                />
                <Text style={[s.currency, { color: themeColors.primary }]}>EUR</Text>
              </View>
            </View>
          ) : null}

          {showAreaM2 ? (
          <View style={s.squareMeterBlock}>
            <View style={s.sectionHeader}>
              <Text style={[s.sectionTitle, { color: themeColors.primary }]}>Serviços por m²</Text>
              <Text style={s.sectionCount}>{squareMeterValues.length}/12</Text>
            </View>

            {squareMeterValues.map((item, index) => {
              const calculated = calculatedSquareMeterValues.find((value) => value.id === item.id);
              const areaNotDemarcated = calculated?.areaNotDemarcated || item.areaMode === 'undemarcated';
              return (
                <View key={item.id} style={s.squareMeterCard}>
                  <View style={s.squareMeterHeader}>
                    <Text style={s.squareMeterTitle}>Valor por m² {index + 1}</Text>
                    <TouchableOpacity
                      onPress={() => removeSquareMeterValue(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close-circle-outline" size={20} color={colors.danger} />
                    </TouchableOpacity>
                  </View>

                  <TextInput
                    style={[s.input, s.squareMeterDescription]}
                    value={item.descricao}
                    onChangeText={(value) => updateSquareMeterValue(item.id, 'descricao', value)}
                    placeholder="Ex.: Aplicação de microcimento"
                    placeholderTextColor={PLACEHOLDER_COLOR}
                    maxLength={60}
                  />

                  <View style={s.areaModeRow}>
                    <TouchableOpacity
                      style={[s.areaModeBtn, !areaNotDemarcated && { backgroundColor: themeColors.primary, borderColor: themeColors.primary }]}
                      onPress={() => updateSquareMeterValue(item.id, 'areaMode', 'defined')}
                      activeOpacity={0.75}
                    >
                      <Text style={[s.areaModeText, !areaNotDemarcated && s.areaModeTextActive]}>
                        Área definida
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.areaModeBtn, areaNotDemarcated && { backgroundColor: themeColors.primary, borderColor: themeColors.primary }]}
                      onPress={() => updateSquareMeterValue(item.id, 'areaMode', 'undemarcated')}
                      activeOpacity={0.75}
                    >
                      <Text style={[s.areaModeText, areaNotDemarcated && s.areaModeTextActive]}>
                        Área não demarcada
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={s.squareMeterInputsRow}>
                    {!areaNotDemarcated ? (
                      <View style={s.areaInputGroup}>
                        <Text style={s.label}>Área</Text>
                        <View style={s.currencyRow}>
                          <TextInput
                            style={[s.input, s.squareMeterNumberInput]}
                            value={item.areaM2}
                            onChangeText={(value) => updateSquareMeterValue(item.id, 'areaM2', sanitizeDecimalInput(value))}
                            placeholder="preencher"
                            placeholderTextColor={PLACEHOLDER_COLOR}
                            keyboardType="numeric"
                            maxLength={9}
                          />
                          <Text style={[s.currency, { color: themeColors.primary }]}>m²</Text>
                        </View>
                      </View>
                    ) : null}

                    <View style={s.priceM2InputGroup}>
                      <Text style={s.label}>Preço/m²</Text>
                      <View style={s.currencyRow}>
                        <TextInput
                          style={[s.input, s.moneyInputWide]}
                          value={item.precoM2}
                          onChangeText={(value) => updateSquareMeterValue(item.id, 'precoM2', formatMoneyInput(value))}
                          placeholder="preencher"
                          placeholderTextColor={PLACEHOLDER_COLOR}
                          keyboardType="numeric"
                          maxLength={12}
                        />
                        <Text style={[s.currency, { color: themeColors.primary }]}>EUR</Text>
                      </View>
                    </View>
                  </View>

                  <Text style={s.squareMeterSubtotal}>
                    {areaNotDemarcated
                      ? `Valor: ${formatMoneyCents(calculated?.rateCents ?? 0)} EUR/m²`
                      : `Subtotal: ${formatMoneyCents(calculated?.totalCents ?? 0)} EUR`}
                  </Text>
                </View>
              );
            })}

            {squareMeterValues.length < 12 && (
              <TouchableOpacity style={s.addBtn} onPress={addSquareMeterValue} activeOpacity={0.7}>
                <Ionicons name="add-circle-outline" size={18} color={themeColors.primary} />
                <Text style={[s.addBtnText, { color: themeColors.primary }]}>Adicionar valor por m²</Text>
              </TouchableOpacity>
            )}

            {squareMeterValuesTotalCents > 0 ? (
              <View style={s.currencyRow}>
                <View style={[s.input, s.readOnlyMoneyInput]}>
                  <Text style={s.readOnlyMoneyText}>{formatMoneyCents(squareMeterValuesTotalCents)}</Text>
                </View>
                <Text style={[s.currency, { color: themeColors.primary }]}>EUR</Text>
              </View>
            ) : null}

            {squareMeterRateTotalCents > 0 ? (
              <View style={[s.currencyRow, s.squareMeterRateSummary]}>
                <View style={[s.input, s.readOnlyMoneyInput]}>
                  <Text style={s.readOnlyMoneyText}>{squareMeterRateDisplayLines.join('\n')}</Text>
                </View>
              </View>
            ) : null}
          </View>
          ) : null}

          <View style={s.field}>
            <Text style={s.label}>Valor a utilizar no orçamento</Text>
            <View style={s.totalModeRow}>
              {TOTAL_VALUE_MODES.map((mode) => (
                <TouchableOpacity
                  key={mode.id}
                  style={[s.totalModeBtn, totalValueMode === mode.id && { backgroundColor: themeColors.primary, borderColor: themeColors.primary }]}
                  onPress={() => setTotalValueMode(mode.id)}
                  activeOpacity={0.75}
                >
                  <Text style={[s.totalModeText, totalValueMode === mode.id && s.totalModeTextActive]}>
                    {mode.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={s.field}>
            <Text style={s.label}>Taxa de IVA</Text>
            <View style={s.currencyRow}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                value={ivaRate}
                onChangeText={(value) => setIvaRate(sanitizeIvaRateInput(value))}
                placeholder="23"
                placeholderTextColor={PLACEHOLDER_COLOR}
                keyboardType="numeric"
                maxLength={6}
              />
              <Text style={[s.currency, { color: themeColors.primary }]}>%</Text>
            </View>
          </View>

          <View style={s.field}>
            <Text style={s.label}>{totalLabel}</Text>
            <View style={s.currencyRow}>
              <View style={[s.input, s.readOnlyMoneyInput, s.totalMoneyInput, { borderColor: themeColors.primary, backgroundColor: themeColors.primarySoft }]}>
                <Text style={[s.totalMoneyText, { color: themeColors.primary }]}>{valorTotal}</Text>
              </View>
              {totalCurrencyLabel ? <Text style={[s.currency, { color: themeColors.primary }]}>{totalCurrencyLabel}</Text> : null}
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={[s.sectionTitle, { color: themeColors.primary }]}>Condições</Text>

          <View style={s.field}>
            <Text style={s.label}>Prazo de Conclusão</Text>
            <View style={s.numUnitRow}>
              <TextInput
                style={[s.input, s.numInput]}
                value={prazoNum}
                onChangeText={(v) => setPrazoNum(v.replace(/\D/g, '').slice(0, 3))}
                keyboardType="numeric"
                maxLength={3}
                placeholder="0"
                placeholderTextColor={PLACEHOLDER_COLOR}
              />
              {UNITS.map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[s.unitBtn, prazoUnit === u && { backgroundColor: themeColors.primary, borderColor: themeColors.primary }]}
                  onPress={() => setPrazoUnit(u)}
                  activeOpacity={0.75}
                >
                  <Text style={[s.unitBtnText, prazoUnit === u && s.unitBtnTextActive]}>{u}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {showWarranty ? (
          <View style={s.field}>
            <Text style={s.label}>Garantia</Text>
            <View style={s.numUnitRow}>
              <TextInput
                style={[s.input, s.numInput]}
                value={garantiaNum}
                onChangeText={(v) => setGarantiaNum(v.replace(/\D/g, '').slice(0, 3))}
                keyboardType="numeric"
                maxLength={3}
                placeholder="0"
                placeholderTextColor={PLACEHOLDER_COLOR}
              />
              {WARRANTY_UNITS.map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[s.unitBtn, garantiaUnit === u && { backgroundColor: themeColors.primary, borderColor: themeColors.primary }]}
                  onPress={() => setGarantiaUnit(u)}
                  activeOpacity={0.75}
                >
                  <Text style={[s.unitBtnText, garantiaUnit === u && s.unitBtnTextActive]}>{u}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          ) : null}

          <View style={s.field}>
            <View style={s.labelRow}>
              <Text style={s.label}>Pagamento</Text>
              <Text style={[s.charCount, pagamento.length >= PAGAMENTO_MAX && s.sectionCountLimit]}>
                {pagamento.length}/{PAGAMENTO_MAX}
              </Text>
            </View>
            <TextInput
              style={[s.input, s.multiline]}
              value={pagamento}
              onChangeText={(v) => setPagamento(v.slice(0, PAGAMENTO_MAX))}
              placeholder="Condições de pagamento..."
              placeholderTextColor={PLACEHOLDER_COLOR}
              multiline
              numberOfLines={3}
              maxLength={PAGAMENTO_MAX}
            />
          </View>
        </View>

        <View style={s.section}>
          <View style={s.sectionHeader}>
            <Text style={[s.sectionTitle, { color: themeColors.primary }]}>Notas</Text>
            <Text style={[s.sectionCount, notas.length >= NOTAS_MAX && s.sectionCountLimit]}>
              {notas.length}/{NOTAS_MAX}
            </Text>
          </View>
          <TouchableOpacity
            style={[s.input, s.multiline, s.notesPreview]}
            onPress={() => setNotesModalVisible(true)}
            activeOpacity={0.75}
          >
            <Text style={[s.notesPreviewText, !notas && s.placeholderText]} numberOfLines={4}>
              {notas || 'Notas adicionais...'}
            </Text>
          </TouchableOpacity>
          {notas.length >= NOTAS_MAX && (
            <Text style={s.limitWarning}>Limite máximo atingido.</Text>
          )}
        </View>

        {historyButton}

        <TouchableOpacity
          style={[s.previewBtn, { borderColor: themeColors.primary }, (generating || previewLoading) && s.pdfBtnDisabled]}
          onPress={verPrevia}
          activeOpacity={0.8}
          disabled={generating || previewLoading}
        >
          {previewLoading ? (
            <ActivityIndicator color={themeColors.primary} size="small" />
          ) : (
            <Ionicons name="eye-outline" size={20} color={themeColors.primary} />
          )}
          <Text style={[s.previewBtnText, { color: themeColors.primary }]}>
            {previewLoading ? 'A preparar prévia...' : 'Ver prévia'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[s.pdfBtn, { backgroundColor: themeColors.primary, shadowColor: themeColors.primary }, (generating || previewLoading) && s.pdfBtnDisabled]}
          onPress={gerarPDF}
          activeOpacity={0.8}
          disabled={generating || previewLoading}
        >
          {generating ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Ionicons name="document-text-outline" size={20} color="#fff" />
          )}
          <Text style={s.pdfBtnText}>
            {generating ? 'A gerar PDF...' : 'Gerar e Partilhar PDF'}
          </Text>
        </TouchableOpacity>

        <View style={{ height: 24 }} />
      </KeyboardAwareScrollView>

      {historyModal}

      <Modal
        visible={previewVisible}
        animationType="slide"
        onRequestClose={() => setPreviewVisible(false)}
      >
        <SafeAreaView style={s.previewContainer} edges={['top', 'bottom']}>
          <View style={s.previewHeader}>
            <View style={s.previewHeaderText}>
              <Text style={s.previewTitle}>Prévia do orçamento</Text>
              <Text style={s.previewSubtitle} numberOfLines={1}>
                {BUDGET_LAYOUTS.find((layout) => layout.id === selectedLayout)?.title || 'Documento'}
              </Text>
            </View>
            <TouchableOpacity
              style={[s.previewCloseBtn, { backgroundColor: themeColors.primary }]}
              onPress={() => setPreviewVisible(false)}
              activeOpacity={0.8}
            >
              <Ionicons name="close-outline" size={20} color="#fff" />
              <Text style={s.previewCloseText}>Fechar</Text>
            </TouchableOpacity>
          </View>
          {previewHtml ? (
            <WebView
              originWhitelist={['*']}
              source={{ html: previewHtml }}
              style={s.previewWebView}
              scalesPageToFit
              setBuiltInZoomControls
              setDisplayZoomControls={false}
              showsVerticalScrollIndicator
            />
          ) : null}
        </SafeAreaView>
      </Modal>

      <Modal
        visible={budgetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setBudgetModalVisible(false)}
      >
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Orçamento Nº</Text>
              <TouchableOpacity onPress={() => setBudgetModalVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-outline" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={s.pickerCurrent}>{numero || '001'}</Text>
            <FlatList
              data={BUDGET_OPTIONS}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => item}
              contentContainerStyle={s.budgetPickerContent}
              initialScrollIndex={Math.max(0, (parseInt(numero || '1', 10) || 1) - 3)}
              getItemLayout={(_, index) => ({ length: 68, offset: 68 * index, index })}
              onScrollToIndexFailed={() => { }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[s.budgetOption, numero === item && { backgroundColor: themeColors.primary, borderColor: themeColors.primary }]}
                  onPress={() => {
                    setNumero(item);
                    setBudgetModalVisible(false);
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={[s.budgetOptionText, numero === item && s.budgetOptionTextActive]}>
                    {item}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={addressModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddressModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={s.modalBackdropTop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView style={s.modalCard} keyboardShouldPersistTaps="handled">
            <View style={s.modalHeader}>
              <Text style={[s.modalTitle, { color: themeColors.primary }]}>Endereço</Text>
              <TouchableOpacity onPress={() => setAddressModalVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-outline" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={s.field}>
              <Text style={s.label}>Rua</Text>
              <TextInput
                style={s.input}
                value={rua}
                onChangeText={setRua}
                placeholder="Nome da rua"
                placeholderTextColor={PLACEHOLDER_COLOR}
                maxLength={45}
              />
            </View>
            <View style={s.field}>
              <Text style={s.label}>Número</Text>
              <TextInput
                style={s.input}
                value={numeroPorta}
                onChangeText={(v) => setNumeroPorta(onlyDigits(v).slice(0, 6))}
                placeholder="Número"
                placeholderTextColor={PLACEHOLDER_COLOR}
                keyboardType="numeric"
                maxLength={6}
              />
            </View>
            <View style={s.field}>
              <Text style={s.label}>Localidade</Text>
              <TextInput
                style={s.input}
                value={localidade}
                onChangeText={setLocalidade}
                placeholder="Localidade"
                placeholderTextColor={PLACEHOLDER_COLOR}
                maxLength={35}
              />
            </View>

            <TouchableOpacity style={[s.modalPrimaryBtn, { backgroundColor: themeColors.primary }]} onPress={saveAddress} activeOpacity={0.8}>
              <Text style={s.modalPrimaryBtnText}>Guardar endereço</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={notesModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNotesModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={s.modalBackdropTop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView style={s.modalCard} keyboardShouldPersistTaps="handled">
            <View style={s.modalHeader}>
              <Text style={[s.modalTitle, { color: themeColors.primary }]}>Notas</Text>
              <Text style={[s.sectionCount, notas.length >= NOTAS_MAX && s.sectionCountLimit]}>
                {notas.length}/{NOTAS_MAX}
              </Text>
            </View>
            <TextInput
              style={[s.input, s.notesModalInput]}
              value={notas}
              onChangeText={(v) => setNotas(v.slice(0, NOTAS_MAX))}
              placeholder="Notas adicionais..."
              placeholderTextColor={PLACEHOLDER_COLOR}
              multiline
              autoFocus
              maxLength={NOTAS_MAX}
            />
            <TouchableOpacity style={[s.modalPrimaryBtn, { backgroundColor: themeColors.primary }]} onPress={() => setNotesModalVisible(false)} activeOpacity={0.8}>
              <Text style={s.modalPrimaryBtnText}>Concluir</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const GOLD = '#EFC049';
const PRIMARY = colors.primary;
const DANGER = colors.danger ?? '#E53E3E';
// Cinza: placeholder precisa parecer vazio (ex.: "preencher"), nao valor digitado.
const PLACEHOLDER_COLOR = '#98A2B3';

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  layoutContent: { padding: 16, paddingBottom: 32 },
  layoutTitle: { fontSize: 22, fontWeight: '800', color: colors.text ?? '#111', marginBottom: 6 },
  layoutSubtitle: { fontSize: 13, lineHeight: 19, color: colors.textSecondary ?? '#667085', marginBottom: 18 },
  layoutGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  layoutCard: {
    width: '48%',
    minWidth: 156,
    flexGrow: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  layoutPreview: {
    height: 132,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    backgroundColor: '#fff',
  },
  previewHeader: { height: 32 },
  previewBody: { padding: 10, gap: 8 },
  previewLine: { height: 7, borderRadius: 4, backgroundColor: '#D5DBE3' },
  previewSplit: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  previewColumn: { flex: 1, gap: 7 },
  previewTotal: { width: 38, height: 42, borderRadius: 6 },
  layoutCardTitle: { fontSize: 13, fontWeight: '800', color: colors.text ?? '#111', marginTop: 10 },
  layoutCardDescription: { fontSize: 11, color: colors.textSecondary ?? '#667085', marginTop: 3 },
  selectedLayoutBar: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
  },
  selectedLayoutLabel: { fontSize: 11, color: colors.textSecondary ?? '#667085', marginBottom: 2 },
  selectedLayoutTitle: { fontSize: 14, fontWeight: '800', color: colors.text ?? '#111' },
  changeLayoutBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 8 },
  changeLayoutText: { fontSize: 13, fontWeight: '700', color: PRIMARY },

  section: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: PRIMARY, marginBottom: 12 },
  sectionCount: { fontSize: 12, color: colors.textSecondary },
  sectionCountLimit: { color: colors.danger ?? '#E53E3E', fontWeight: '700' },
  limitWarning: { fontSize: 11, color: colors.danger ?? '#E53E3E', marginTop: 4 },

  row: { flexDirection: 'row', gap: 12 },
  field: { marginBottom: 10 },
  budgetNumberField: { width: 156, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 },

  input: {
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 14,
    color: colors.text ?? '#111',
    backgroundColor: '#FAFBFC',
  },
  inputSmall: { flex: 1, textAlign: 'center' },
  yearInput: { width: 66, textAlign: 'center' },
  budgetNumberInputWrap: {
    width: 74,
    minHeight: 40,
    paddingHorizontal: 8,
    paddingVertical: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  budgetNumberInput: {
    flex: 1,
    height: 40,
    padding: 0,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: colors.text ?? '#111',
  },
  budgetPickerBtn: {
    width: 20,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  multiline: { textAlignVertical: 'top', paddingTop: 10 },
  selectInput: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  selectInputText: { fontSize: 14, fontWeight: '600', color: colors.text ?? '#111' },
  placeholderText: { color: PLACEHOLDER_COLOR, fontWeight: '400' },
  touchInput: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  touchInputText: { flex: 1, fontSize: 14, color: colors.text ?? '#111' },
  notesPreview: { minHeight: 90 },
  notesPreviewText: { fontSize: 14, lineHeight: 20, color: colors.text ?? '#111' },
  obraSuggestions: {
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    borderRadius: 8,
    backgroundColor: '#fff',
    marginTop: 6,
    overflow: 'hidden',
  },
  obraSuggestionItem: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border ?? '#DDE1E7',
  },
  obraSuggestionTitle: { fontSize: 13, fontWeight: '700', color: colors.text ?? '#111' },
  obraSuggestionSubtitle: { fontSize: 11, color: colors.textSecondary ?? '#667085', marginTop: 2 },
  obraSuggestionValue: { fontSize: 12, fontWeight: '700', color: PRIMARY },

  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slash: { fontSize: 18, fontWeight: '700', color: PRIMARY, marginHorizontal: 2 },
  currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  currency: { fontSize: 13, fontWeight: '700', color: PRIMARY },
  readOnlyMoneyInput: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    backgroundColor: '#F2F4F7',
  },
  readOnlyMoneyText: { fontSize: 14, fontWeight: '700', color: colors.text ?? '#111' },
  totalMoneyInput: { borderColor: PRIMARY, backgroundColor: '#EEF4FF' },
  totalMoneyText: { fontSize: 16, fontWeight: '800', color: PRIMARY },
  totalModeRow: { flexDirection: 'row', gap: 8 },
  totalModeBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    backgroundColor: '#FAFBFC',
  },
  totalModeBtnActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  totalModeText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary ?? '#667085',
    textAlign: 'center',
  },
  totalModeTextActive: { color: '#fff' },
  squareMeterBlock: {
    marginBottom: 12,
    paddingTop: 2,
  },
  squareMeterCard: {
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
    backgroundColor: '#FAFBFC',
  },
  squareMeterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  squareMeterTitle: { fontSize: 12, fontWeight: '800', color: colors.text ?? '#111' },
  squareMeterDescription: { marginBottom: 8, backgroundColor: '#fff' },
  areaModeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  areaModeBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    backgroundColor: '#fff',
  },
  areaModeBtnActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  areaModeText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.textSecondary ?? '#667085',
    textAlign: 'center',
  },
  areaModeTextActive: { color: '#fff' },
  squareMeterInputsRow: { flexDirection: 'row', gap: 10 },
  squareMeterInputGroup: { flex: 1, minWidth: 0 },
  squareMeterNumberInput: { flex: 1, backgroundColor: '#fff' },
  // Material: quantidade/unidade dividem a linha; valor unitário
  // ocupa a largura toda do card (cabe 2.500,00 e bem mais).
  materialQtyGroup: { flex: 1.15, minWidth: 0 },
  materialUnitGroup: { flex: 0.85, minWidth: 0 },
  materialValueGroup: { marginTop: 10 },
  // m²: preço ganha mais largura que a área.
  areaInputGroup: { flex: 1, minWidth: 0 },
  priceM2InputGroup: { flex: 1.45, minWidth: 0 },
  moneyInputWide: {
    flex: 1,
    minWidth: 150,
    backgroundColor: '#fff',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
  },
  squareMeterSubtotal: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY,
    textAlign: 'right',
  },
  squareMeterRateSummary: { marginTop: 8 },

  // Number + unit selector (Prazo / Garantia)
  numUnitRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  numInput: { width: 64, textAlign: 'center' },
  unitBtn: {
    flex: 1,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    alignItems: 'center',
    backgroundColor: '#FAFBFC',
  },
  unitBtnActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  unitBtnText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary ?? '#888' },
  unitBtnTextActive: { color: '#fff' },

  // Inline label + char counter row
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  charCount: { fontSize: 11, color: colors.textSecondary ?? '#888' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalBackdropTop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-start',
    padding: 18,
    paddingTop: Platform.OS === 'ios' ? 70 : 36,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: PRIMARY },
  pickerCurrent: {
    alignSelf: 'center',
    minWidth: 96,
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '800',
    color: PRIMARY,
    marginBottom: 14,
  },
  budgetPickerContent: {
    paddingHorizontal: 4,
    paddingVertical: 4,
    gap: 8,
  },
  budgetOption: {
    width: 60,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAFBFC',
  },
  budgetOptionActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  budgetOptionText: { fontSize: 13, fontWeight: '700', color: colors.text ?? '#111' },
  budgetOptionTextActive: { color: '#fff' },
  modalPrimaryBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  modalPrimaryBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  notesModalInput: {
    minHeight: 180,
    maxHeight: 240,
    textAlignVertical: 'top',
    marginBottom: 12,
  },

  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  itemNum: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    flexShrink: 0,
  },
  itemNumText: { fontSize: 12, fontWeight: '700', color: '#fff' },
  itemInput: { flex: 1, minHeight: 40 },
  removeBtn: { paddingTop: 8 },

  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
    marginTop: 4,
  },
  addBtnText: { fontSize: 14, color: PRIMARY, fontWeight: '600' },

  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PRIMARY,
    borderRadius: 12,
    paddingVertical: 16,
    marginTop: 0,
    shadowColor: PRIMARY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  pdfBtnDisabled: { opacity: 0.6 },
  pdfBtnText: { fontSize: 16, fontWeight: '700', color: '#fff' },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 15,
    marginTop: 12,
    marginBottom: 20,
  },
  previewBtnText: { fontSize: 16, fontWeight: '700' },
  previewContainer: { flex: 1, backgroundColor: '#fff' },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border ?? '#DDE1E7',
    backgroundColor: '#fff',
  },
  previewHeaderText: { flex: 1 },
  previewTitle: { fontSize: 17, fontWeight: '800', color: colors.text ?? '#111' },
  previewSubtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  previewCloseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  previewCloseText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  previewWebView: { flex: 1, backgroundColor: '#fff' },

  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    paddingVertical: 14,
    marginTop: 12,
  },
  historyBtnText: { fontSize: 14, fontWeight: '700', color: PRIMARY },
  historyModalCard: { maxHeight: '85%' },
  historyHint: { fontSize: 12, lineHeight: 17, color: colors.textSecondary, marginBottom: 12 },
  historyList: { flexGrow: 0, maxHeight: 420 },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border ?? '#DDE1E7',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#FAFBFC',
  },
  historyItemMain: { flex: 1 },
  historyItemTitle: { fontSize: 14, fontWeight: '800', color: colors.text ?? '#111' },
  historyItemSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  historyItemTotal: { fontSize: 12, fontWeight: '700', color: PRIMARY, marginTop: 4 },
  historyRemoveBtn: { padding: 6 },
  historyEmpty: { fontSize: 13, lineHeight: 19, color: colors.textSecondary, paddingVertical: 12 },
});
