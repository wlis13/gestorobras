// src/components/KeyboardAwareScrollView.js
//
// ScrollView que não deixa o teclado cobrir o campo em edição,
// Android e iOS.
//
// Causa do problema anterior: no Android o app usa
// softwareKeyboardLayoutMode "resize" (app.json), ou seja, a janela
// já encolhe quando o teclado sobe. Somar a isso um
// KeyboardAvoidingView com behavior="height" encolhia a área útil
// duas vezes e o campo focado ficava abaixo da parte visível,
// escondido atrás do teclado. Além disso, nada rolava a tela até
// o campo focado: o respiro no fim do conteúdo só ajuda se a tela
// realmente rolar.
//
// Correção, em três partes:
//   1. KeyboardAvoidingView só no iOS ("padding"); no Android quem
//      ajusta é o "resize" do sistema, sem desconto duplicado;
//   2. ao abrir o teclado (e ao trocar de campo com ele aberto),
//      mede o campo focado e rola a tela até ele ficar visível
//      acima do teclado, com respiro;
//   3. paddingBottom generoso no conteúdo (extraBottomPadding),
//      para campos no fim do formulário poderem subir.
//
// Uso: troque <ScrollView ...> por <KeyboardAwareScrollView ...>
// com as mesmas props (style, contentContainerStyle, refreshControl
// etc.). containerStyle estiliza o invólucro (útil em modais).

import React, { useEffect, useRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
} from 'react-native';

// Respiro entre o campo focado e o topo do teclado.
const FOCUSED_FIELD_MARGIN = 28;

// Pilha de instâncias montadas: com um modal de formulário aberto
// sobre a tela, só a instância mais recente (a do modal) rola até
// o campo focado; a tela de fundo fica quieta.
const mountedInstances = [];

export default function KeyboardAwareScrollView({
  children,
  style,
  containerStyle,
  contentContainerStyle,
  extraBottomPadding = 160,
  keyboardVerticalOffset = 0,
  onScroll,
  ...scrollViewProps
}) {
  const scrollRef = useRef(null);
  const offsetYRef = useRef(0);
  const keyboardTopRef = useRef(null);
  // Último campo/teclado já acomodados: evita brigar com a rolagem
  // manual do usuário enquanto ele digita no mesmo campo.
  const handledRef = useRef({ input: null, keyboardTop: null });
  const instanceRef = useRef({});

  const ensureFocusedFieldVisible = () => {
    if (mountedInstances[mountedInstances.length - 1] !== instanceRef.current) return;
    const scroll = scrollRef.current;
    const focused = TextInput.State?.currentlyFocusedInput?.();
    if (!scroll || !focused?.measureInWindow) return;

    scroll.measureInWindow((scrollX, scrollY, scrollWidth, scrollHeight) => {
      focused.measureInWindow((inputX, inputY, inputWidth, inputHeight) => {
        const scrollTop = scrollY;
        const scrollBottom = scrollY + scrollHeight;
        // Parte visível da lista: até o fim dela ou até o teclado,
        // o que vier primeiro.
        const visibleBottom = keyboardTopRef.current != null
          ? Math.min(scrollBottom, keyboardTopRef.current)
          : scrollBottom;
        const inputTop = inputY;
        const inputBottom = inputY + inputHeight;

        let delta = 0;
        if (inputBottom > visibleBottom - FOCUSED_FIELD_MARGIN) {
          delta = inputBottom - (visibleBottom - FOCUSED_FIELD_MARGIN);
        } else if (inputTop < scrollTop + 8) {
          delta = inputTop - (scrollTop + 8);
        }
        if (delta !== 0) {
          scroll.scrollTo({
            y: Math.max(0, offsetYRef.current + delta),
            animated: true,
          });
        }
      });
    });
  };

  useEffect(() => {
    mountedInstances.push(instanceRef.current);
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (event) => {
      const end = event?.endCoordinates;
      keyboardTopRef.current = end ? end.screenY : null;
      handledRef.current = { input: null, keyboardTop: null };
      // Espera a janela terminar de encolher (Android "resize" /
      // padding do iOS) antes de medir e rolar.
      setTimeout(ensureFocusedFieldVisible, Platform.OS === 'ios' ? 60 : 120);
    };
    const onHide = () => {
      keyboardTopRef.current = null;
      handledRef.current = { input: null, keyboardTop: null };
    };

    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);

    // Troca de campo com o teclado já aberto não dispara evento de
    // teclado; confere de tempos em tempos se o foco mudou para um
    // campo escondido e acomoda só nesse caso.
    const timer = setInterval(() => {
      if (keyboardTopRef.current == null) return;
      const focused = TextInput.State?.currentlyFocusedInput?.();
      if (!focused) return;
      const handled = handledRef.current;
      if (handled.input === focused && handled.keyboardTop === keyboardTopRef.current) {
        return;
      }
      handledRef.current = { input: focused, keyboardTop: keyboardTopRef.current };
      ensureFocusedFieldVisible();
    }, 300);

    return () => {
      const index = mountedInstances.indexOf(instanceRef.current);
      if (index >= 0) mountedInstances.splice(index, 1);
      showSub.remove();
      hideSub.remove();
      clearInterval(timer);
    };
  }, []);

  return (
    <KeyboardAvoidingView
      style={[{ flex: 1 }, containerStyle]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      <ScrollView
        ref={scrollRef}
        style={[{ flex: 1 }, style]}
        contentContainerStyle={[
          contentContainerStyle,
          // Último da lista: garante o respiro mesmo se a tela já
          // definiu um paddingBottom menor.
          { paddingBottom: extraBottomPadding },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        onScroll={(event) => {
          offsetYRef.current = event.nativeEvent.contentOffset.y;
          onScroll?.(event);
        }}
        scrollEventThrottle={16}
        {...scrollViewProps}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
