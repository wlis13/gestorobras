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

import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  Modal, Image, ActivityIndicator, Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { ImageCropperModal } from 'another-react-native-image-cropper';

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
// Recorte com gestos via another-react-native-image-cropper: o usuario
// dimensiona a caixa com o dedo (arrastar/pincar e alcas de canto), em
// qualquer formato (quadrado, retangulo horizontal/vertical, livre), e
// confirma no OK. So depois do OK a parte selecionada vira a logo
// (logoAsset), usada na previa e enviada ao salvar (uploadCompanyLogo).
// Cancelar nao altera a logo atual.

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
    // Sem o editor nativo: o recorte e feito no ImageCropperModal
    // (another-react-native-image-cropper), livre e com botao OK.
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
                  label="Código postal"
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

      <ImageCropperModal
        visible={!!pendingLogoAsset}
        sourceUri={pendingLogoAsset?.uri || ''}
        sourceWidth={pendingLogoAsset?.width || 1}
        sourceHeight={pendingLogoAsset?.height || 1}
        modes={['draw', 'pan-zoom']}
        defaultMode="draw"
        outputQuality={0.92}
        labels={{
          cancel: 'Cancelar',
          confirm: 'OK',
          instructions:
            'Arraste as alças com o dedo para dimensionar o recorte em qualquer formato e toque em OK para usar esta parte.',
          errorMessage: 'Não foi possível recortar esta imagem. Tente outra foto.',
        }}
        theme={{ colors: { rectBorder: themeColors.accent } }}
        onCancel={() => setPendingLogoAsset(null)}
        onConfirm={(result) => {
          setLogoAsset({
            ...pendingLogoAsset,
            uri: result.uri,
            width: result.width,
            height: result.height,
          });
          setPendingLogoAsset(null);
        }}
        onError={() => {
          Alert.alert(
            'Não foi possível recortar',
            'Algo deu errado ao recortar a imagem. Tente novamente ou escolha outra foto.'
          );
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
    alignItems: 'flex-start',
    gap: 12,
  },
  column: {
    flex: 1,
  },
  postalColumn: {
    flex: 1,
  },
  cityColumn: {
    flex: 1.45,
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
  branchLabel: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
  },
});
