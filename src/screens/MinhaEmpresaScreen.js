// src/screens/MinhaEmpresaScreen.js
//
// Tela "Minha Empresa": cadastro/edicao da empresa do usuario (nome, ramo,
// paleta de cores, contatos e logo), geracao de convites para funcionarios
// e entrada em uma empresa existente por codigo de convite.
//
// Dois usos:
//   - onboarding (prop onboarding): unica tela liberada para usuario
//     logado SEM empresa. Ele cria a propria empresa (vira dono/admin)
//     ou entra com codigo de convite. Nao ha acesso a Home/obras/
//     materiais antes disso; ao concluir, o AuthContext confirma o
//     vinculo no banco e o navigator troca para a Home da empresa certa.
//   - MinhaEmpresa (menu, ja com empresa): editar dados, gerar/revogar
//     convites.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  Modal, Image, ActivityIndicator, Share, PanResponder,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

import { useAuth } from '../context/AuthContext';
import { useObras } from '../context/ObraContext';
import { useMaterials } from '../context/MaterialContext';
import Input from '../components/Input';
import PhoneInput from '../components/PhoneInput';
import Button from '../components/Button';
import KeyboardAwareScrollView from '../components/KeyboardAwareScrollView';
import { useTheme } from '../context/ThemeContext';
import { colors } from '../styles/globalStyles';
import {
  COMPANY_BRANCHES,
  COLOR_PALETTES,
  getBranchLabel,
  isWorkshopBranch,
  getDefaultBudgetModules,
  getMyCompany,
  createCompany,
  updateCompany,
  uploadCompanyLogo,
  createInvite,
  listInvites,
  revokeInvite,
  previewInvite,
  acceptInvite,
  formatInviteCode,
} from '../services/companyService';
import { clearAllCompanyCaches } from '../services/cacheScope';

const MODULE_LABELS = {
  area_m2: 'Área (m²)',
  materiais: 'Materiais',
  etapas: 'Etapas',
  mao_de_obra: 'Mão de obra',
  produtos: 'Produtos',
  garantia: 'Garantia',
  veiculo: 'Veículo',
  deslocamento: 'Deslocamento',
};

const ROLE_LABELS = {
  owner: 'Dono',
  admin: 'Administrador',
  member: 'Funcionário',
};

const emptyForm = {
  name: '',
  legal_name: '',
  tax_id: '',
  address: '',
  postal_code: '',
  city: '',
  phone: '',
  email: '',
  website: '',
  branch: 'revestimento-epoxi',
  color_palette: COLOR_PALETTES[0].id,
};

function formFromCompany(company) {
  if (!company) return { ...emptyForm };
  return {
    name: company.name || '',
    legal_name: company.legal_name || '',
    tax_id: company.tax_id || '',
    address: company.address || '',
    postal_code: company.postal_code || '',
    city: company.city || '',
    phone: company.phone || '',
    email: company.email || '',
    website: company.website || '',
    branch: company.branch || 'outro',
    color_palette: company.color_palette || COLOR_PALETTES[0].id,
  };
}


// ─── Recorte da logo ────────────────────────────────────────────────────────
// Tela propria de recorte (o editor nativo do ImagePicker nao deixava
// claro como confirmar nem permitia escolher orientacao). O usuario
// escolhe Livre / Horizontal / Quadrada / Vertical, arrasta a caixa,
// redimensiona pelo canto inferior direito e confirma no botao OK bem
// visivel. So depois do OK a parte selecionada vira a logo (logoAsset),
// usada no cadastro/Minha Empresa e enviada ao salvar.
const LOGO_CROP_OPTIONS = [
  { id: 'livre', label: 'Livre', aspect: null },
  { id: 'horizontal', label: 'Horizontal', aspect: 3 / 2 },
  { id: 'quadrada', label: 'Quadrada', aspect: 1 },
  { id: 'vertical', label: 'Vertical', aspect: 2 / 3 },
];
const MIN_CROP = 0.12;
const clamp01 = (value) => Math.min(1, Math.max(0, value));

// Maior caixa centrada com a proporcao pedida dentro da imagem exibida.
function centeredCropRect(aspect, display) {
  if (!aspect || !display.width || !display.height) {
    return { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
  }
  const ratio = aspect * (display.height / display.width); // w/h normalizado
  let w = 0.92;
  let h = w / ratio;
  if (h > 0.92) {
    h = 0.92;
    w = h * ratio;
  }
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

function LogoCropModal({ asset, themeColors, onCancel, onConfirm }) {
  const [optionId, setOptionId] = useState('livre');
  const [rect, setRect] = useState({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
  const [boxSize, setBoxSize] = useState({ width: 0, height: 0 });
  const [applying, setApplying] = useState(false);
  const stateRef = useRef({});
  stateRef.current = { ...stateRef.current, rect, boxSize, optionId, asset };

  const display = (() => {
    if (!asset?.width || !asset?.height || !boxSize.width || !boxSize.height) {
      return { width: boxSize.width, height: boxSize.height, left: 0, top: 0 };
    }
    const scale = Math.min(boxSize.width / asset.width, boxSize.height / asset.height);
    const width = asset.width * scale;
    const height = asset.height * scale;
    return {
      width,
      height,
      left: (boxSize.width - width) / 2,
      top: (boxSize.height - height) / 2,
    };
  })();
  stateRef.current.display = display;

  useEffect(() => {
    if (asset) {
      setOptionId('livre');
      setRect({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
    }
  }, [asset]);

  const selectOption = (option) => {
    setOptionId(option.id);
    setRect(centeredCropRect(option.aspect, display));
  };

  const makePanResponder = (mode) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        stateRef.current.startRect = stateRef.current.rect;
      },
      onPanResponderMove: (_event, gesture) => {
        const { startRect, display: disp, optionId: currentOption } = stateRef.current;
        if (!startRect || !disp.width || !disp.height) return;
        const dx = gesture.dx / disp.width;
        const dy = gesture.dy / disp.height;
        if (mode === 'move') {
          setRect({
            ...startRect,
            x: Math.min(1 - startRect.w, Math.max(0, startRect.x + dx)),
            y: Math.min(1 - startRect.h, Math.max(0, startRect.y + dy)),
          });
          return;
        }
        const aspect = LOGO_CROP_OPTIONS.find((o) => o.id === currentOption)?.aspect;
        let w = clamp01(startRect.w + dx);
        let h = clamp01(startRect.h + dy);
        w = Math.max(MIN_CROP, Math.min(w, 1 - startRect.x));
        h = Math.max(MIN_CROP, Math.min(h, 1 - startRect.y));
        if (aspect) {
          const ratio = aspect * (disp.height / disp.width);
          h = w / ratio;
          if (startRect.y + h > 1) {
            h = 1 - startRect.y;
            w = h * ratio;
          }
          if (h < MIN_CROP) {
            h = MIN_CROP;
            w = Math.min(1 - startRect.x, h * ratio);
          }
        }
        setRect({ ...startRect, w, h });
      },
    });

  const moveResponder = useRef(makePanResponder('move')).current;
  const resizeResponder = useRef(makePanResponder('resize')).current;

  const handleConfirm = async () => {
    if (!asset?.uri || applying) return;
    setApplying(true);
    try {
      const originX = Math.round(rect.x * asset.width);
      const originY = Math.round(rect.y * asset.height);
      const width = Math.max(1, Math.min(asset.width - originX, Math.round(rect.w * asset.width)));
      const height = Math.max(1, Math.min(asset.height - originY, Math.round(rect.h * asset.height)));
      const cropped = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ crop: { originX, originY, width, height } }],
        { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG }
      );
      onConfirm({
        ...asset,
        uri: cropped.uri,
        width: cropped.width || width,
        height: cropped.height || height,
      });
    } catch (error) {
      Alert.alert(
        'Não foi possível recortar',
        'A foto inteira será usada como logo. Você pode trocar depois.'
      );
      onConfirm(asset);
    } finally {
      setApplying(false);
    }
  };

  if (!asset) return null;

  return (
    <Modal visible transparent={false} animationType="slide" onRequestClose={onCancel}>
      <SafeAreaView style={[styles.cropContainer, { backgroundColor: themeColors.background }]}>
        <Text style={styles.cropTitle}>Recortar logo</Text>
        <Text style={styles.cropHint}>
          Escolha a orientação, arraste a caixa sobre a parte da foto que quer usar
          e toque em OK para confirmar.
        </Text>
        <View style={styles.cropOptionsRow}>
          {LOGO_CROP_OPTIONS.map((option) => {
            const selected = optionId === option.id;
            return (
              <TouchableOpacity
                key={option.id}
                style={[
                  styles.cropOption,
                  selected && {
                    backgroundColor: themeColors.primary,
                    borderColor: themeColors.primary,
                  },
                ]}
                onPress={() => selectOption(option)}
                activeOpacity={0.8}
              >
                <Text style={[styles.cropOptionText, selected && styles.cropOptionTextSelected]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View
          style={styles.cropBox}
          onLayout={(event) => setBoxSize(event.nativeEvent.layout)}
        >
          <Image
            source={{ uri: asset.uri }}
            style={{
              position: 'absolute',
              left: display.left,
              top: display.top,
              width: display.width,
              height: display.height,
            }}
            resizeMode="stretch"
          />
          <View
            {...moveResponder.panHandlers}
            style={[
              styles.cropRect,
              {
                left: display.left + rect.x * display.width,
                top: display.top + rect.y * display.height,
                width: rect.w * display.width,
                height: rect.h * display.height,
                borderColor: themeColors.accent,
              },
            ]}
          >
            <View
              {...resizeResponder.panHandlers}
              style={[styles.cropHandle, { backgroundColor: themeColors.accent }]}
            >
              <Ionicons name="resize-outline" size={16} color={themeColors.onAccent} />
            </View>
          </View>
        </View>
        <View style={styles.cropActions}>
          <TouchableOpacity style={styles.cropCancelBtn} onPress={onCancel} activeOpacity={0.8}>
            <Text style={styles.cropCancelText}>Cancelar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.cropOkBtn, { backgroundColor: themeColors.primary }]}
            onPress={handleConfirm}
            disabled={applying}
            activeOpacity={0.85}
          >
            {applying ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={24} color="#FFFFFF" />
                <Text style={styles.cropOkText}>OK — usar esta parte</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export default function MinhaEmpresaScreen({ navigation, onboarding = false, onLogout }) {
  const { user, company: authCompany, refreshCompany, logout } = useAuth();
  const { colors: themeColors, applyPalette, applyCompanyPalette } = useTheme();
  const { loadObras } = useObras();
  const { loadMaterials } = useMaterials();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [company, setCompany] = useState(null);
  const [foundationMissing, setFoundationMissing] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [nameError, setNameError] = useState(null);
  const [branchModalVisible, setBranchModalVisible] = useState(false);
  const [logoAsset, setLogoAsset] = useState(null);
  const [pendingLogoAsset, setPendingLogoAsset] = useState(null);

  // Convites (gerar)
  const [invites, setInvites] = useState([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [lastInviteCode, setLastInviteCode] = useState(null);

  // Convite (aceitar)
  const [acceptCode, setAcceptCode] = useState('');
  const [accepting, setAccepting] = useState(false);

  const isManager = company?.company_role === 'owner' || company?.company_role === 'admin';
  const canEdit = !company || isManager;
  const logoUri = logoAsset?.uri || company?.logo_url || null;

  const load = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await getMyCompany(user.id, { forceRefresh: true });
    if (error?.code === 'COMPANY_FOUNDATION_MISSING') {
      setFoundationMissing(true);
      setCompany(null);
    } else {
      setFoundationMissing(false);
      setCompany(data);
      applyCompanyPalette(data);
      setForm(formFromCompany(data));
      setLogoAsset(null);
      if (data && (data.company_role === 'owner' || data.company_role === 'admin')) {
        const inviteResult = await listInvites(data.id);
        setInvites(inviteResult.data ?? []);
      } else {
        setInvites([]);
      }
    }
    setLoading(false);
  }, [user?.id, applyCompanyPalette]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    const unsubscribe = navigation.addListener('focus', load);
    return unsubscribe;
  }, [navigation, load]);

  // Apos criar empresa ou aceitar convite: apaga qualquer cache local
  // anterior, reconfirma o vinculo no banco (AuthContext) e recarrega
  // obras/materiais ja no escopo da empresa certa. No onboarding, e essa
  // confirmacao que faz o navigator sair daqui para a Home.
  const activateCompany = async () => {
    await clearAllCompanyCaches();
    const confirmed = await refreshCompany();
    loadObras();
    loadMaterials();
    return confirmed;
  };

  const setField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (field === 'name') setNameError(null);
  };

  const pickLogo = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      Alert.alert('Permissão negada', 'Acesso à galeria negado.');
      return;
    }
    // Sem o editor nativo: o recorte e feito na nossa tela
    // (LogoCropModal), com orientacao horizontal/vertical e botao OK.
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 1,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.length) return;
    setPendingLogoAsset(result.assets[0]);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      setNameError('Nome da empresa é obrigatório');
      return;
    }
    if (!user?.id) return;

    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim() };

      if (!company) {
        payload.budget_modules = getDefaultBudgetModules(form.branch);
        const { data: created, error } = await createCompany(user.id, payload);
        if (!created) {
          Alert.alert('Não foi possível criar a empresa', error?.message || 'Tente novamente.');
          return;
        }
        let savedCompany = created;
        let logoWarning = null;
        if (logoAsset) {
          const upload = await uploadCompanyLogo(created.id, logoAsset);
          if (upload.data?.publicUrl) {
            const updated = await updateCompany(created.id, { logo_url: upload.data.publicUrl });
            if (updated.data) savedCompany = { ...updated.data, company_role: 'owner' };
          } else {
            logoWarning = upload.error?.message;
          }
        }
        setCompany(savedCompany);
        setForm(formFromCompany(savedCompany));
        setLogoAsset(null);
        // Limpa caches, confirma o vinculo e libera a Home da nova
        // empresa (gate do navigator). Sem confirmacao, o usuario fica
        // na tela de bloqueio/onboarding com opcao de tentar de novo:
        // nunca cai nos dados de outra empresa.
        applyPalette(savedCompany.color_palette || form.color_palette);
        const confirmed = await activateCompany();
        if (!confirmed) {
          Alert.alert(
            'Empresa criada',
            'Sua empresa foi criada, mas ainda não conseguimos confirmar o vínculo. ' +
              'Toque em "Tentar novamente" para entrar.'
          );
          return;
        }
        if (logoWarning) {
          Alert.alert(
            'Empresa criada',
            `Sua empresa foi criada, mas a logo não foi enviada: ${logoWarning}`
          );
        } else if (!onboarding) {
          Alert.alert('Empresa criada', error?.message || 'Sua empresa foi criada com sucesso.');
        }
        return;
      }

      if (form.branch !== company.branch) {
        payload.budget_modules = getDefaultBudgetModules(form.branch);
      }
      if (logoAsset) {
        const upload = await uploadCompanyLogo(company.id, logoAsset);
        if (upload.data?.publicUrl) {
          payload.logo_url = upload.data.publicUrl;
        } else {
          Alert.alert('Logo não enviada', upload.error?.message || 'Tente enviar a logo novamente.');
          return;
        }
      }

      const { data: updated, error } = await updateCompany(company.id, payload);
      if (!updated) {
        Alert.alert('Não foi possível salvar', error?.message || 'Tente novamente.');
        return;
      }
      const savedCompany = { ...updated, company_role: company.company_role };
      applyPalette(savedCompany.color_palette || form.color_palette);
      setCompany(savedCompany);
      setForm(formFromCompany(savedCompany));
      setLogoAsset(null);
      Alert.alert('Empresa salva', 'Os dados da empresa foram atualizados.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvite = async () => {
    if (!company || !user?.id) return;
    setCreatingInvite(true);
    try {
      const { data, error } = await createInvite({
        companyId: company.id,
        createdBy: user.id,
        email: inviteEmail,
        role: inviteRole,
      });
      if (!data) {
        Alert.alert('Não foi possível criar o convite', error?.message || 'Tente novamente.');
        return;
      }
      setLastInviteCode(data.formattedCode || formatInviteCode(data.code));
      setInviteEmail('');
      const inviteResult = await listInvites(company.id);
      setInvites(inviteResult.data ?? []);
    } finally {
      setCreatingInvite(false);
    }
  };

  const shareInviteCode = async (code) => {
    try {
      await Share.share({
        message:
          `Você foi convidado para entrar na empresa ${company?.name || ''} no app Gestor Obras. ` +
          `Crie sua conta com um e-mail novo, faça login e digite o código na tela inicial: ${code}. ` +
          'O código vale por 7 dias.',
      });
    } catch (_) {
      // Usuario cancelou o compartilhamento.
    }
  };

  const handleRevokeInvite = (invite) => {
    Alert.alert(
      'Revogar convite',
      `Revogar o código ${formatInviteCode(invite.code)}? Ele deixará de funcionar.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Revogar',
          style: 'destructive',
          onPress: async () => {
            const { error } = await revokeInvite(invite.id);
            if (error) {
              Alert.alert('Não foi possível revogar', error.message);
              return;
            }
            setInvites((current) =>
              current.map((item) => (item.id === invite.id ? { ...item, status: 'revoked' } : item))
            );
          },
        },
      ]
    );
  };

  const handleAcceptInvite = async () => {
    if (!acceptCode.trim()) {
      Alert.alert('Código do convite', 'Digite o código que você recebeu.');
      return;
    }
    // Conta que ja tem empresa nao aceita outro convite por aqui.
    if (company || authCompany) {
      Alert.alert(
        'Você já tem uma empresa',
        'Sua conta já está vinculada a uma empresa. Para entrar em outra, ' +
          'use uma conta sem empresa ou peça ao dono para remover seu vínculo atual.'
      );
      return;
    }
    setAccepting(true);
    let preview;
    try {
      preview = await previewInvite(acceptCode);
    } finally {
      setAccepting(false);
    }
    if (!preview.data) {
      Alert.alert(
        'Convite não encontrado',
        preview.error?.message || 'Confira o código e tente novamente.'
      );
      return;
    }
    const roleLabel = ROLE_LABELS[preview.data.invite_role] || preview.data.invite_role;
    Alert.alert(
      'Entrar na empresa',
      `Entrar na empresa ${preview.data.company_name} como ${roleLabel}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Entrar',
          onPress: async () => {
            setAccepting(true);
            try {
              const { data, error } = await acceptInvite(acceptCode);
              if (!data) {
                Alert.alert('Não foi possível entrar', error?.message || 'Tente novamente.');
                return;
              }
              setAcceptCode('');
              // Limpa caches da conta anterior, confirma o vinculo com
              // a empresa que convidou e libera somente os dados dela.
              applyCompanyPalette(data);
              const confirmed = await activateCompany();
              if (!confirmed) {
                Alert.alert(
                  'Convite aceito',
                  'Você entrou na empresa, mas ainda não conseguimos confirmar o vínculo. ' +
                    'Toque em "Tentar novamente" para entrar.'
                );
                return;
              }
              Alert.alert('Bem-vindo', `Você entrou na empresa ${confirmed.name || data.name}.`);
              if (!onboarding) {
                load();
              }
            } finally {
              setAccepting(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]} edges={['bottom']}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={themeColors.primary} />
          <Text style={styles.mutedText}>Carregando sua empresa...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const activeModules = Object.entries(
    company?.budget_modules && Object.keys(company.budget_modules).length > 0 && form.branch === company.branch
      ? company.budget_modules
      : getDefaultBudgetModules(form.branch)
  )
    .filter(([, enabled]) => enabled)
    .map(([key]) => (key === 'materiais' && isWorkshopBranch(form.branch) ? 'Peças' : MODULE_LABELS[key] || key));

  const pendingInvites = invites.filter((invite) => invite.status === 'pending');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]} edges={['bottom']}>
      <KeyboardAwareScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>Minha Empresa</Text>
          <Text style={styles.subtitle}>
            {company
              ? `${company.name} · você é ${ROLE_LABELS[company.company_role] || 'membro'}`
              : 'Cadastre sua empresa ou entre em uma empresa existente com um código de convite.'}
          </Text>

          {onboarding ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Para começar, escolha uma opção</Text>
              <Text style={styles.mutedText}>
                Você ainda não faz parte de nenhuma empresa. Cadastre a sua
                empresa (você será o dono/administrador) ou digite o código
                de convite que recebeu para entrar na empresa de outra pessoa.
                Nenhum dado de outra empresa é exibido antes disso.
              </Text>
              <Button
                title="Sair da conta"
                variant="secondary"
                onPress={onLogout || logout}
              />
            </View>
          ) : null}

          {foundationMissing ? (
            <View style={[styles.card, styles.warningCard]}>
              <Ionicons name="information-circle-outline" size={22} color={colors.warning} />
              <Text style={styles.warningText}>
                A estrutura de empresas ainda não foi ativada no banco de dados.
                Por segurança, nenhum dado de empresa é exibido até ela ser ativada.
              </Text>
            </View>
          ) : null}

          {!company && !foundationMissing ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Tenho um código de convite</Text>
              <Text style={styles.mutedText}>
                Se o dono da empresa te enviou um código, digite aqui para entrar
                na empresa dele como funcionário ou administrador.
              </Text>
              <Input
                label="Código do convite"
                value={acceptCode}
                onChangeText={setAcceptCode}
                placeholder="Ex.: ABCD-2345"
                autoCapitalize="characters"
                autoCorrect={false}
              />
              <Button
                title="Entrar na empresa"
                variant="secondary"
                loading={accepting}
                onPress={handleAcceptInvite}
              />
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {company ? 'Dados da empresa' : 'Criar minha empresa'}
            </Text>

            {company && !canEdit ? (
              <Text style={styles.mutedText}>
                Somente o dono ou um administrador pode editar os dados da empresa.
              </Text>
            ) : null}

            <TouchableOpacity
              style={styles.logoPicker}
              onPress={canEdit && !foundationMissing ? pickLogo : undefined}
              activeOpacity={canEdit ? 0.8 : 1}
            >
              {logoUri ? (
                <Image source={{ uri: logoUri }} style={styles.logoImage} resizeMode="contain" />
              ) : (
                <View style={styles.logoPlaceholder}>
                  <Ionicons name="business-outline" size={36} color={colors.textSecondary} />
                  <Text style={styles.mutedText}>Logo da empresa</Text>
                </View>
              )}
              {canEdit && !foundationMissing ? (
                <Text style={styles.logoHint}>
                  {logoUri ? 'Toque para trocar a logo' : 'Toque para escolher a logo'}
                </Text>
              ) : null}
            </TouchableOpacity>

            <Input
              label="Nome da empresa"
              required
              value={form.name}
              onChangeText={(value) => setField('name', value)}
              placeholder="Ex.: Empresa Exemplo"
              error={nameError}
              editable={canEdit && !foundationMissing}
            />
            <Input
              label="Razão social"
              value={form.legal_name}
              onChangeText={(value) => setField('legal_name', value)}
              placeholder="Ex.: Empresa Exemplo, Lda"
              editable={canEdit && !foundationMissing}
            />
            <Input
              label="NIF / CNPJ"
              value={form.tax_id}
              onChangeText={(value) => setField('tax_id', value)}
              placeholder="Número fiscal da empresa"
              editable={canEdit && !foundationMissing}
            />

            <Text style={styles.label}>Ramo de atividade</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => canEdit && !foundationMissing && setBranchModalVisible(true)}
              activeOpacity={canEdit ? 0.8 : 1}
            >
              <Text style={styles.selectorText}>{getBranchLabel(form.branch)}</Text>
              <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
            <Text style={styles.hint}>
              Módulos de orçamento deste ramo: {activeModules.join(', ') || 'nenhum'}.
            </Text>

            <Text style={styles.label}>Paleta de cores</Text>
            <View style={styles.paletteRow}>
              {COLOR_PALETTES.map((palette) => {
                const selected = form.color_palette === palette.id;
                return (
                  <TouchableOpacity
                    key={palette.id}
                    style={[
                      styles.paletteOption,
                      selected && {
                        borderColor: palette.primary,
                        backgroundColor: themeColors.primarySoft,
                      },
                    ]}
                    onPress={() => canEdit && !foundationMissing && setField('color_palette', palette.id)}
                    activeOpacity={canEdit ? 0.8 : 1}
                  >
                    <View style={styles.paletteSwatches}>
                      <View style={[styles.swatch, { backgroundColor: palette.primary }]} />
                      <View style={[styles.swatch, { backgroundColor: palette.secondary }]} />
                      <View style={[styles.swatch, { backgroundColor: palette.accent }]} />
                    </View>
                    <Text style={styles.paletteName}>{palette.name}</Text>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={18} color={palette.primary} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>

            <Input
              label="Endereço"
              value={form.address}
              onChangeText={(value) => setField('address', value)}
              placeholder="Ex.: Rua das Flores, 123"
              editable={canEdit && !foundationMissing}
            />
            <View style={styles.twoColumns}>
              <View style={styles.postalColumn}>
                <Input
                  label="Código postal / CEP"
                  value={form.postal_code}
                  onChangeText={(value) => setField('postal_code', value)}
                  placeholder="Ex.: 1000-100"
                  editable={canEdit && !foundationMissing}
                />
              </View>
              <View style={styles.cityColumn}>
                <Input
                  label="Cidade"
                  value={form.city}
                  onChangeText={(value) => setField('city', value)}
                  placeholder="Ex.: Cidade Exemplo"
                  editable={canEdit && !foundationMissing}
                />
              </View>
            </View>
            <PhoneInput
              label="Telefone / WhatsApp"
              value={form.phone}
              onChangeText={(value) => setField('phone', value)}
              placeholder="Ex.: 912 345 678"
              editable={canEdit && !foundationMissing}
            />
            <Input
              label="E-mail"
              value={form.email}
              onChangeText={(value) => setField('email', value)}
              placeholder="Ex.: contato@empresa-exemplo.pt"
              keyboardType="email-address"
              autoCapitalize="none"
              editable={canEdit && !foundationMissing}
            />
            <Input
              label="Site"
              value={form.website}
              onChangeText={(value) => setField('website', value)}
              placeholder="Ex.: www.empresa-exemplo.pt"
              autoCapitalize="none"
              editable={canEdit && !foundationMissing}
            />

            {canEdit && !foundationMissing ? (
              <Button
                title={company ? 'Salvar alterações' : 'Criar empresa'}
                loading={saving}
                onPress={handleSave}
              />
            ) : null}
          </View>

          {company && isManager && !foundationMissing ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Convidar funcionário</Text>
              <Text style={styles.mutedText}>
                Gere um código e compartilhe com a pessoa. Ela cria a conta dela,
                abre esta tela e digita o código para entrar na sua empresa.
                O código vale por 7 dias e só pode ser usado uma vez.
              </Text>

              <Input
                label="E-mail do convidado (opcional)"
                value={inviteEmail}
                onChangeText={setInviteEmail}
                placeholder="Se preencher, só esse e-mail consegue aceitar"
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.label}>Papel na empresa</Text>
              <View style={styles.roleRow}>
                {[
                  { id: 'member', label: 'Funcionário' },
                  { id: 'admin', label: 'Administrador' },
                ].map((option) => (
                  <TouchableOpacity
                    key={option.id}
                    style={[
                      styles.roleOption,
                      inviteRole === option.id && {
                        borderColor: themeColors.primary,
                        backgroundColor: themeColors.primarySoft,
                      },
                    ]}
                    onPress={() => setInviteRole(option.id)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.roleOptionText,
                        inviteRole === option.id && { color: themeColors.primary },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Button
                title="Gerar código de convite"
                variant="secondary"
                loading={creatingInvite}
                onPress={handleCreateInvite}
              />

              {lastInviteCode ? (
                <View style={styles.inviteCodeBox}>
                  <Text style={styles.mutedText}>Código gerado:</Text>
                  <Text style={styles.inviteCode}>{lastInviteCode}</Text>
                  <Button
                    title="Compartilhar código"
                    variant="outline"
                    onPress={() => shareInviteCode(lastInviteCode)}
                  />
                </View>
              ) : null}

              {pendingInvites.length > 0 ? (
                <View style={styles.inviteList}>
                  <Text style={styles.label}>Convites pendentes</Text>
                  {pendingInvites.map((invite) => (
                    <View key={invite.id} style={styles.inviteRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inviteRowCode}>{formatInviteCode(invite.code)}</Text>
                        <Text style={styles.mutedText}>
                          {ROLE_LABELS[invite.role] || invite.role}
                          {invite.email ? ` · ${invite.email}` : ''}
                          {invite.expires_at
                            ? ` · válido até ${new Date(invite.expires_at).toLocaleDateString('pt-BR')}`
                            : ''}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => shareInviteCode(formatInviteCode(invite.code))}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="share-outline" size={22} color={themeColors.secondary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleRevokeInvite(invite)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="trash-outline" size={22} color={colors.danger} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
      </KeyboardAwareScrollView>

      <LogoCropModal
        asset={pendingLogoAsset}
        themeColors={themeColors}
        onCancel={() => setPendingLogoAsset(null)}
        onConfirm={(croppedAsset) => {
          setLogoAsset(croppedAsset);
          setPendingLogoAsset(null);
        }}
      />

      <Modal
        visible={branchModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBranchModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.cardTitle}>Ramo de atividade</Text>
            {COMPANY_BRANCHES.map((branch) => (
              <TouchableOpacity
                key={branch.id}
                style={styles.branchRow}
                onPress={() => {
                  setField('branch', branch.id);
                  setBranchModalVisible(false);
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.branchLabel}>{branch.label}</Text>
                {form.branch === branch.id ? (
                  <Ionicons name="checkmark" size={20} color={themeColors.primary} />
                ) : null}
              </TouchableOpacity>
            ))}
            <Button
              title="Cancelar"
              variant="outline"
              onPress={() => setBranchModalVisible(false)}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 16,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  warningCard: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  warningText: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 10,
  },
  mutedText: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 6,
  },
  hint: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 17,
    marginBottom: 16,
  },
  logoPicker: {
    alignItems: 'center',
    marginBottom: 16,
  },
  logoImage: {
    width: 160,
    height: 100,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
  },
  logoPlaceholder: {
    width: 160,
    height: 100,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  logoHint: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.secondary,
    marginTop: 8,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 6,
  },
  selectorText: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
  },
  paletteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  paletteOption: {
    width: '47%',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  paletteOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: '#EFF6FF',
  },
  paletteSwatches: {
    flexDirection: 'row',
    gap: 6,
  },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
  },
  paletteName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  twoColumns: {
    flexDirection: 'row',
    gap: 12,
  },
  column: {
    flex: 1,
  },
  postalColumn: {
    flex: 0.75,
  },
  cityColumn: {
    flex: 1.7,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  roleOption: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  roleOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: '#EFF6FF',
  },
  roleOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  roleOptionTextSelected: {
    color: colors.primary,
  },
  inviteCodeBox: {
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    padding: 16,
    borderRadius: 10,
    backgroundColor: colors.background,
  },
  inviteCode: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 2,
    color: colors.primary,
  },
  inviteList: {
    marginTop: 20,
  },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  inviteRowCode: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    gap: 4,
  },
  branchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cropContainer: {
    flex: 1,
    padding: 16,
  },
  cropTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 4,
  },
  cropHint: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: 12,
  },
  cropOptionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  cropOption: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  cropOptionText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  cropOptionTextSelected: {
    color: '#FFFFFF',
  },
  cropBox: {
    flex: 1,
    backgroundColor: '#111827',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 16,
  },
  cropRect: {
    position: 'absolute',
    borderWidth: 3,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  cropHandle: {
    position: 'absolute',
    right: -14,
    bottom: -14,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  cropActions: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'stretch',
  },
  cropCancelBtn: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  cropCancelText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  cropOkBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropOkText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  branchLabel: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
  },
});
