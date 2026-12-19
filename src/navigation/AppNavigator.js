import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, TouchableOpacity, Pressable, ActivityIndicator, Linking,
  Animated, StyleSheet, Platform, StatusBar as RNStatusBar, BackHandler,
  useWindowDimensions,
} from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

import HomeScreen from '../screens/HomeScreen';
import NovaObraScreen from '../screens/NovaObraScreen';
import EditObraScreen from '../screens/EditObraScreen';
import ObraDetalhesScreen from '../screens/ObraDetalhesScreen';
import AtividadesScreen from '../screens/AtividadesScreen';
import CreateActivityScreen from '../screens/CreateActivityScreen';
import FotosScreen from '../screens/FotosScreen';
import EditPhotoScreen from '../screens/EditPhotoScreen';
import PhotoViewerScreen from '../screens/PhotoViewerScreen';
import DocumentosScreen from '../screens/DocumentosScreen';
import EditDocumentScreen from '../screens/EditDocumentScreen';
import MaterialsListScreen from '../screens/Materials/MaterialsListScreen';
import CreateMaterialScreen from '../screens/Materials/CreateMaterialScreen';
import CriarOrcamentoScreen from '../screens/CriarOrcamentoScreen';
import ChatQuestionScreen from '../screens/ChatQuestionScreen';
import ObraMateriaisScreen from '../screens/ObraMateriaisScreen';
import ProdutosGlobalnavyScreen from '../screens/ProdutosGlobalnavyScreen';
import MinhaEmpresaScreen from '../screens/MinhaEmpresaScreen';
import FinancasScreen from '../screens/FinancasScreen';
import ConfiguracoesScreen from '../screens/ConfiguracoesScreen';
import IntegracoesScreen from '../screens/IntegracoesScreen';
import { canAccessFinances } from '../services/financeService';
import { canManageIntegrations } from '../services/integrationService';
import LoginScreen from '../screens/Auth/LoginScreen';
import RegisterScreen from '../screens/Auth/RegisterScreen';
import ForgotPasswordScreen from '../screens/Auth/ForgotPasswordScreen';
import ResetPasswordScreen from '../screens/Auth/ResetPasswordScreen';
import { parseAuthParamsFromUrl } from '../utils/authRecovery';
import { lockPortraitOrientation } from '../utils/screenOrientation';

import { colors } from '../styles/globalStyles';
import { getBranchTerms } from '../services/companyService';

const Stack = createNativeStackNavigator();

const MENU_WIDTH = 280;

const MENU_ITEMS = [
  { id: 'home',      label: 'Tela Principal',          icon: 'home-outline',                screen: 'Home' },
  { id: 'materials', label: 'Catálogo de Materiais', icon: 'cube-outline',               screen: 'MaterialsList' },
  { id: 'cursos',    label: 'Cursos',                  icon: 'school-outline',             screen: 'Cursos' },
  { id: 'budget',    label: 'Criar Orçamento',        icon: 'receipt-outline',            screen: 'CriarOrcamento' },
  // Finanças: só owner/admin da empresa (member nem vê o item).
  { id: 'financas',  label: 'Finanças',               icon: 'wallet-outline',             screen: 'Financas', financeOnly: true },
  { id: 'chat',      label: 'ChatQuestion',            icon: 'help-circle-outline',         screen: 'ChatQuestion' },
  { id: 'minha-empresa', label: 'Minha Empresa',       icon: 'business-outline',           screen: 'MinhaEmpresa' },
  // Configurações: última opção do menu, só owner/admin (integrações
  // da empresa, como a conexão com o Moloni).
  { id: 'configuracoes', label: 'Configurações',      icon: 'settings-outline',           screen: 'Configuracoes', integrationsOnly: true },
];

const makeDefaultScreenOptions = (themeColors) => ({
  headerStyle: {
    backgroundColor: themeColors.primary,
  },
  headerTintColor: '#FFFFFF',
  headerTitleStyle: {
    fontWeight: '700',
    fontSize: 17,
  },
  headerBackTitle: 'Voltar',
  contentStyle: {
    backgroundColor: themeColors.background,
  },
});


// Primeiro nome de quem esta logado, para a saudacao do header.
// Fonte: metadados do Supabase Auth (ex.: nome vindo do Google) ou
// campos de nome do perfil, se existirem. Sem nome cadastrado, usa a
// parte do e-mail antes do @ (sem numeros/separadores), capitalizada.
function getFirstName(user) {
  if (!user) return null;
  const metadata = user.user_metadata || user.raw_user_meta_data || {};
  const identityData = user.identities?.[0]?.identity_data || {};
  const candidates = [
    metadata.given_name,
    metadata.full_name,
    metadata.name,
    identityData.given_name,
    identityData.full_name,
    identityData.name,
    user.full_name,
    user.display_name,
    user.name,
  ];
  for (const candidate of candidates) {
    const first = String(candidate || '').trim().split(/\s+/)[0];
    if (first) return first;
  }
  const emailPrefix = String(user.email || '').split('@')[0];
  const token = emailPrefix.split(/[._-]+/).filter(Boolean)[0] || '';
  const cleaned = token.replace(/[0-9]+/g, '');
  if (!cleaned) return null;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

// Saudacao conforme o horario local do aparelho:
// Bom dia 05:00-11:59, Boa tarde 12:00-17:59, Boa noite 18:00-04:59.
function getGreetingPeriod(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </Stack.Navigator>
  );
}

// ─── Gate de onboarding multi-empresa ────────────────────────────────────────
// Usuario logado SEM empresa confirmada ve SOMENTE esta tela (criar a
// propria empresa como dono ou entrar com codigo de convite). Home, obras
// e materiais nao existem nesta arvore de navegacao.
function OnboardingStack({ onLogout }) {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="OnboardingEmpresa">
        {({ navigation }) => (
          <MinhaEmpresaScreen navigation={navigation} onboarding onLogout={onLogout} />
        )}
      </Stack.Screen>
    </Stack.Navigator>
  );
}

// Erro ao confirmar a empresa ou estrutura de empresas nao ativada no
// banco: bloqueia sem liberar nenhum dado (sem fallback legado), com
// opcao de tentar de novo ou sair da conta.
function CompanyBlockedScreen({ title, message, onRetry, onLogout }) {
  const [retrying, setRetrying] = useState(false);
  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };
  return (
    <View style={blockedStyles.container}>
      <Ionicons name="business-outline" size={56} color={colors.primary} />
      <Text style={blockedStyles.title}>{title}</Text>
      <Text style={blockedStyles.message}>{message}</Text>
      <TouchableOpacity
        style={blockedStyles.primaryButton}
        onPress={handleRetry}
        disabled={retrying}
        activeOpacity={0.8}
      >
        {retrying ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={blockedStyles.primaryButtonText}>Tentar novamente</Text>
        )}
      </TouchableOpacity>
      <TouchableOpacity style={blockedStyles.secondaryButton} onPress={onLogout} activeOpacity={0.8}>
        <Text style={blockedStyles.secondaryButtonText}>Sair da conta</Text>
      </TouchableOpacity>
    </View>
  );
}

const blockedStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    backgroundColor: '#F3F4F6',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text ?? '#111111',
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 10,
  },
  message: {
    fontSize: 15,
    lineHeight: 21,
    color: '#4B5563',
    textAlign: 'center',
    marginBottom: 24,
  },
  primaryButton: {
    alignSelf: 'stretch',
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  secondaryButton: {
    alignSelf: 'stretch',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  secondaryButtonText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
});

function AppStack({ onLogout }) {
  const { user, company } = useAuth();
  const { width: windowWidth } = useWindowDimensions();
  const firstName = getFirstName(user);
  const [greetingPeriod, setGreetingPeriod] = useState(() => getGreetingPeriod());
  // Atualiza a saudacao se o app ficar aberto atravessando a virada
  // de periodo (checagem leve de minuto em minuto).
  useEffect(() => {
    const timer = setInterval(() => {
      setGreetingPeriod((current) => {
        const next = getGreetingPeriod();
        return next === current ? current : next;
      });
    }, 60000);
    return () => clearInterval(timer);
  }, []);
  const greeting = firstName ? `${greetingPeriod}, ${firstName}` : greetingPeriod;
  const terms = getBranchTerms(company);
  const { colors: themeColors, applyCompanyPalette } = useTheme();

  // Paleta da empresa confirmada no gate de onboarding.
  useEffect(() => {
    if (company) applyCompanyPalette(company);
  }, [company, applyCompanyPalette]);
  // menuMounted  → whether the overlay elements exist in the tree
  // menuVisible  → used only to toggle the header icon (hamburger ↔ X)
  const [menuMounted,  setMenuMounted]  = useState(false);
  const [menuVisible,  setMenuVisible]  = useState(false);
  const navRef = useRef(null);
  const menuTransitionRef = useRef(0);

  const slideAnim      = useRef(new Animated.Value(-MENU_WIDTH)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const iconRotation   = useRef(new Animated.Value(0)).current;

  // Offset so the overlay starts exactly below the navigation header
  const STATUS_H   = Platform.OS === 'android' ? (RNStatusBar.currentHeight || 24) : 44;
  const HEADER_H   = 56;
  const OVERLAY_TOP = STATUS_H + HEADER_H;

  const resetAnimValues = () => {
    slideAnim.setValue(-MENU_WIDTH);
    overlayOpacity.setValue(0);
    iconRotation.setValue(0);
  };

  const openMenu = (nav) => {
    if (nav) navRef.current = nav;
    const transitionId = menuTransitionRef.current + 1;
    menuTransitionRef.current = transitionId;
    slideAnim.stopAnimation();
    overlayOpacity.stopAnimation();
    iconRotation.stopAnimation();
    setMenuMounted(true);
    setMenuVisible(true);
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(overlayOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(iconRotation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (!finished || menuTransitionRef.current !== transitionId) return;
    });
  };

  const closeMenu = () => {
    if (!menuMounted && !menuVisible) return;
    const transitionId = menuTransitionRef.current + 1;
    menuTransitionRef.current = transitionId;
    slideAnim.stopAnimation();
    overlayOpacity.stopAnimation();
    iconRotation.stopAnimation();
    setMenuVisible(false);
    Animated.parallel([
      Animated.timing(slideAnim,      { toValue: -MENU_WIDTH, duration: 200, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: 0,           duration: 180, useNativeDriver: true }),
      Animated.timing(iconRotation,   { toValue: 0,           duration: 260, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (!finished || menuTransitionRef.current !== transitionId) return;
      setMenuMounted(false);
      resetAnimValues();
    });
  };

  const dismissMenuImmediately = () => {
    menuTransitionRef.current += 1;
    slideAnim.stopAnimation();
    overlayOpacity.stopAnimation();
    iconRotation.stopAnimation();
    setMenuVisible(false);
    setMenuMounted(false);
    resetAnimValues();
  };

  const handleMenuItemPress = (screen) => {
    const navigableScreens = ['Home', 'MaterialsList', 'Cursos', 'CriarOrcamento', 'Financas', 'ChatQuestion', 'MinhaEmpresa', 'Configuracoes'];
    const nav = navRef.current;
    dismissMenuImmediately();
    if (navigableScreens.includes(screen) && nav) {
      if (screen === 'Home') {
        if (nav.canGoBack?.()) {
          nav.popToTop();
        } else {
          nav.navigate('Home');
        }
      } else {
        nav.push(screen);
      }
    }
  };

  useEffect(() => {
    if (!menuVisible) return undefined;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeMenu();
      return true;
    });

    return () => subscription.remove();
  }, [menuVisible]);

  // Full 360° spin on open, reverse on close — icon swaps at the 180° midpoint
  const spin = iconRotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const hamburgerOpacity = iconRotation.interpolate({
    inputRange: [0, 0.42, 0.58],
    outputRange: [1, 0, 0],
  });
  const xOpacity = iconRotation.interpolate({
    inputRange: [0.42, 0.58, 1],
    outputRange: [0, 1, 1],
  });

  const renderMenuIcon = (color = '#FFFFFF') => (
    <Animated.View style={{ transform: [{ rotate: spin }], width: 22, height: 22 }}>
      <Animated.View style={{ position: 'absolute', top: 0, left: 0, opacity: hamburgerOpacity }}>
        <Ionicons name="menu-outline" size={22} color={color} />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', top: 0, left: 0, opacity: xOpacity }}>
        <Ionicons name="close-outline" size={22} color={color} />
      </Animated.View>
    </Animated.View>
  );

  const renderHeaderMenuButton = (nav) => (
    <Pressable
      onPress={() => menuVisible ? closeMenu() : openMenu(nav)}
      style={({ pressed }) => [
        headerStyles.iconButton,
        pressed && headerStyles.iconButtonPressed,
      ]}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      pressRetentionOffset={{ top: 28, bottom: 28, left: 28, right: 28 }}
      android_ripple={{ color: 'rgba(255,255,255,0.25)', borderless: true, radius: 24 }}
      accessibilityRole="button"
      accessibilityLabel={menuVisible ? 'Fechar menu' : 'Abrir menu'}
    >
      {renderMenuIcon()}
    </Pressable>
  );

  return (
    <View style={{ flex: 1 }}>
      <Stack.Navigator
        screenOptions={({ navigation: nav }) => ({
          ...makeDefaultScreenOptions(themeColors),
          headerRight: () => renderHeaderMenuButton(nav),
        })}
      >
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={({ navigation: nav }) => ({
            headerTitleAlign: 'left',
            headerTitle: () => {
              const compact = windowWidth < 360;
              // Largura util do titulo: tela menos os dois botoes
              // laterais (48px cada) e as margens do header. Assim a
              // saudacao + titulo cabem sem apertar nem sobrepor os
              // botoes, e textos longos truncam com reticencias.
              const titleWidth = Math.max(132, windowWidth - 136);
              return (
                <View
                  style={[headerStyles.titleContainer, { width: titleWidth }]}
                  accessibilityLabel={`${greeting}. ${terms.isWorkshop ? 'Gestor de Serviços' : 'Gestor Obras'}`}
                >
                  <Ionicons
                    name="construct-outline"
                    size={compact ? 20 : 22}
                    color="#FFFFFF"
                    style={headerStyles.titleIcon}
                  />
                  <View style={headerStyles.titleTexts}>
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={[headerStyles.greeting, compact && headerStyles.greetingCompact]}
                    >
                      {greeting}
                    </Text>
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={[headerStyles.title, compact && headerStyles.titleCompact]}
                    >
                      {terms.isWorkshop ? 'Gestor de Serviços' : 'Gestor Obras'}
                    </Text>
                  </View>
                </View>
              );
            },
            headerLeft: () => (
              <TouchableOpacity
                onPress={onLogout}
                style={headerStyles.iconButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel="Sair da conta"
              >
                <Ionicons name="log-out-outline" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            ),
            headerRight: () => renderHeaderMenuButton(nav),
          })}
        />

        <Stack.Screen
          name="NovaObra"
          component={NovaObraScreen}
          options={{ title: terms.newWork }}
        />
        <Stack.Screen
          name="EditObra"
          component={EditObraScreen}
          options={{ title: terms.editWork }}
        />

        <Stack.Screen
          name="ObraDetalhes"
          component={ObraDetalhesScreen}
          options={({ route }) => ({
            title: route.params?.obraName || 'Detalhes',
          })}
        />

        <Stack.Screen
          name="Atividades"
          component={AtividadesScreen}
          options={{ title: 'Atividades' }}
        />
        <Stack.Screen
          name="CreateActivity"
          component={CreateActivityScreen}
          options={({ route }) => ({
            title: route.params?.activity ? 'Editar Atividade' : 'Nova Atividade',
          })}
        />
        <Stack.Screen
          name="Fotos"
          component={FotosScreen}
          options={{ title: 'Galeria de Fotos' }}
        />
        <Stack.Screen
          name="EditPhoto"
          component={EditPhotoScreen}
          options={{ title: 'Editar Foto' }}
        />
        <Stack.Screen
          name="PhotoViewer"
          component={PhotoViewerScreen}
          options={{
            headerShown: false,
            animation: 'fade',
            contentStyle: { backgroundColor: '#000000' },
          }}
        />
        <Stack.Screen
          name="Documentos"
          component={DocumentosScreen}
          options={{ title: 'Documentos' }}
        />
        <Stack.Screen
          name="EditDocument"
          component={EditDocumentScreen}
          options={{ title: 'Editar Documento' }}
        />

        <Stack.Screen
          name="Materiais"
          component={ObraMateriaisScreen}
          options={{ title: terms.materials }}
        />

        <Stack.Screen
          name="MaterialsList"
          component={MaterialsListScreen}
          options={{ title: terms.catalog }}
        />
        <Stack.Screen
          name="Cursos"
          component={ProdutosGlobalnavyScreen}
          options={{ title: 'Cursos' }}
          initialParams={{ access: 'cursos', initialMode: 'academy' }}
        />
        <Stack.Screen
          name="MinhaEmpresa"
          component={MinhaEmpresaScreen}
          options={{ title: 'Minha Empresa' }}
        />
        <Stack.Screen
          name="Financas"
          component={FinancasScreen}
          options={{ title: 'Finanças' }}
        />
        <Stack.Screen
          name="Configuracoes"
          component={ConfiguracoesScreen}
          options={{ title: 'Configurações' }}
        />
        <Stack.Screen
          name="Integracoes"
          component={IntegracoesScreen}
          options={{ title: 'Integrações' }}
        />
        <Stack.Screen
          name="CreateMaterial"
          component={CreateMaterialScreen}
          options={({ route }) => ({
            title: route.params?.materialId ? `Editar ${terms.material}` : terms.isWorkshop ? 'Nova Peça' : 'Novo Material',
          })}
        />
        <Stack.Screen
          name="CriarOrcamento"
          component={CriarOrcamentoScreen}
          options={{ title: 'Criar Orçamento' }}
        />
        <Stack.Screen
          name="ChatQuestion"
          component={ChatQuestionScreen}
          options={{ title: 'ChatQuestion' }}
        />
      </Stack.Navigator>

      {/* Overlays are fully unmounted when the menu is not in use */}
      {menuMounted && (
        <>
          {/* Dark backdrop */}
          <Pressable
            style={[menuStyles.backdrop, { top: OVERLAY_TOP }]}
            onPress={closeMenu}
            accessibilityRole="button"
            accessibilityLabel="Fechar menu"
          >
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { opacity: overlayOpacity, backgroundColor: 'rgba(0,0,0,0.55)' }]}
            />
          </Pressable>

          {/* Sliding panel */}
          <Animated.View
            pointerEvents="auto"
            style={[menuStyles.panel, { top: OVERLAY_TOP, backgroundColor: themeColors.surface, transform: [{ translateX: slideAnim }] }]}
          >
            <View style={[menuStyles.panelHeader, { backgroundColor: themeColors.primarySoft }]}>
              <Text style={[menuStyles.panelTitle, { color: themeColors.primary }]}>Menu</Text>
              <Pressable
                style={({ pressed }) => [
                  menuStyles.closeButton,
                  { backgroundColor: pressed ? themeColors.primarySoft : themeColors.surface },
                ]}
                onPress={closeMenu}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                pressRetentionOffset={{ top: 28, bottom: 28, left: 28, right: 28 }}
                android_ripple={{ color: themeColors.primarySoft, borderless: true, radius: 24 }}
                accessibilityRole="button"
                accessibilityLabel="Fechar menu"
              >
                <Ionicons name="close-outline" size={24} color={themeColors.primary} />
              </Pressable>
            </View>

            {MENU_ITEMS.filter((item) => (!item.adminOnly || user?.role === 'admin') && (!item.financeOnly || canAccessFinances(user)) && (!item.integrationsOnly || canManageIntegrations(user))).map((rawItem) => { const item = rawItem.id === 'materials' ? { ...rawItem, label: terms.catalog } : rawItem; return (
              <Pressable
                key={item.id}
                style={({ pressed }) => [
                  menuStyles.item,
                  pressed && { backgroundColor: themeColors.primarySoft, opacity: 0.9 },
                ]}
                onPress={() => handleMenuItemPress(item.screen)}
                pressRetentionOffset={{ top: 32, bottom: 32, left: 32, right: 32 }}
                android_ripple={{ color: themeColors.primarySoft, borderless: false }}
                accessibilityRole="button"
                accessibilityLabel={item.label}
              >
                <View style={[menuStyles.itemIconWrap, { backgroundColor: themeColors.primarySoft }]}>
                  <Ionicons name={item.icon} size={22} color={themeColors.primary} />
                </View>
                <Text style={[menuStyles.itemLabel, { color: themeColors.text }]}>{item.label}</Text>
                <Ionicons name="chevron-forward-outline" size={16} color="#BBBBBB" />
              </Pressable>
            ); })}
          </Animated.View>
        </>
      )}
    </View>
  );
}


const headerStyles = StyleSheet.create({
  // Botoes laterais com tamanho fixo: nao crescem nem sao apertados
  // pelo titulo, em nenhuma largura de tela.
  iconButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  iconButtonPressed: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    opacity: 0.9,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  titleIcon: {
    flexShrink: 0,
    marginRight: 7,
  },
  titleTexts: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  greeting: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '600',
    letterSpacing: 0,
  },
  greetingCompact: {
    fontSize: 11,
    lineHeight: 14,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 19,
    fontWeight: '700',
    letterSpacing: 0,
  },
  titleCompact: {
    fontSize: 15,
    lineHeight: 18,
  },
});

const menuStyles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    elevation: 10,
  },
  panel: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: MENU_WIDTH,
    backgroundColor: '#FFFFFF',
    zIndex: 20,
    elevation: 16,
    shadowColor: '#000',
    shadowOffset: { width: -3, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  panelHeader: {
    minHeight: 58,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E8E8E8',
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text ?? '#111111',
  },
  closeButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: '#F2F4F7',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    width: '100%',
    minHeight: 72,
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E8E8E8',
  },
  itemIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  itemLabel: {
    flex: 1,
    fontSize: 15,
    color: '#333333',
    fontWeight: '500',
  },
});

// ─── Deep-link helpers ───────────────────────────────────────────────────────

function parseFragment(url) {
  try {
    const hashIdx = url.indexOf('#')
    const queryIdx = url.indexOf('?')
    let fragment = ''

    if (hashIdx !== -1) {
      fragment = url.slice(hashIdx + 1)
    } else if (queryIdx !== -1) {
      fragment = url.slice(queryIdx + 1)
    }

    if (!fragment) return {}

    const params = {}
    fragment.split('&').forEach(pair => {
      const eqIdx = pair.indexOf('=')
      if (eqIdx === -1) return
      try {
        const k = decodeURIComponent(pair.slice(0, eqIdx))
        const v = decodeURIComponent(pair.slice(eqIdx + 1))
        if (k) params[k] = v
      } catch {
        // par malformado — ignorar sem quebrar os demais
      }
    })

    return params
  } catch {
    return {}
  }
}

export default function AppNavigator() {
  const { user, loading, logout, company, companyStatus, companyError, refreshCompany } = useAuth();
  const [resetSession, setResetSession] = useState(null);

  useEffect(() => {
    lockPortraitOrientation()
      .catch((error) => {
        console.warn('[Orientation] Nao foi possivel bloquear em retrato:', error?.message);
      });
  }, []);

  useEffect(() => {
    function handleUrl(url) {
      if (!url) return

      console.log('[DeepLink] URL recebida:', url)
      const params = parseAuthParamsFromUrl(url)
      console.log('[DeepLink] type:', params.type, '| access_token presente:', Boolean(params.access_token))

      if (params.type === 'recovery' && params.access_token) {
        console.log('[DeepLink] Fluxo de recuperação detectado — navegando para ResetPassword')
        setResetSession({
          accessToken: params.access_token,
          refreshToken: params.refresh_token ?? null,
        })
      }
    }

    Linking.getInitialURL()
      .then(url => {
        console.log('[DeepLink] getInitialURL:', url)
        handleUrl(url)
      })
      .catch(err => console.error('[DeepLink] Erro em getInitialURL:', err))

    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url))
    return () => sub.remove()
  }, []);

  // Splash enquanto a sessao/empresa nao foi confirmada no banco:
  // nenhum dado de empresa e exibido neste estado.
  if (loading || (user && companyStatus === 'loading')) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F3F4F6' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (resetSession) {
    return (
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="ResetPassword">
            {() => (
              <ResetPasswordScreen
                accessToken={resetSession.accessToken}
                refreshToken={resetSession.refreshToken}
                onComplete={() => setResetSession(null)}
              />
            )}
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
    );
  }

  if (!user) {
    return (
      <NavigationContainer>
        <AuthStack />
      </NavigationContainer>
    );
  }

  // Logado sem empresa: onboarding obrigatorio (criar empresa ou codigo
  // de convite). Sem Home, sem obras, sem materiais.
  if (companyStatus === 'none') {
    return (
      <NavigationContainer key={`onboarding-${user.id}`}>
        <OnboardingStack onLogout={logout} />
      </NavigationContainer>
    );
  }

  // Estrutura de empresas ausente ou erro ao confirmar o vinculo:
  // bloqueia sem liberar dados de nenhuma empresa.
  if (companyStatus !== 'ready' || !company) {
    const foundationMissing = companyStatus === 'foundation_missing';
    return (
      <CompanyBlockedScreen
        title={foundationMissing ? 'Empresas ainda não ativadas' : 'Não foi possível confirmar sua empresa'}
        message={
          companyError?.message ||
          (foundationMissing
            ? 'A estrutura de empresas ainda não foi ativada no banco de dados. Por segurança, nenhum dado de empresa é exibido até ela ser ativada.'
            : 'Verifique sua conexão e tente novamente. Por segurança, nenhum dado de empresa é exibido até confirmarmos seu vínculo.')
        }
        onRetry={refreshCompany}
        onLogout={logout}
      />
    );
  }

  // Somente com empresa confirmada a Home e liberada. A chave por
  // usuario+empresa zera o estado de navegacao ao trocar de conta,
  // para nunca reaproveitar telas/dados da conta anterior.
  return (
    <NavigationContainer key={`app-${user.id}-${company.id}`}>
      <AppStack onLogout={logout} />
    </NavigationContainer>
  );
}
