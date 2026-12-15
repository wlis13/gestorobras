// src/components/KeyboardAwareScrollView.js
//
// ScrollView que não deixa o teclado cobrir os campos, Android e iOS.
//
// Por que não só KeyboardAvoidingView: no Android o app usa
// softwareKeyboardLayoutMode "resize" (app.json) e no iOS o
// comportamento é "padding"; nos dois casos o último campo da tela
// (ex.: e-mail do convite no fim de Minha Empresa) só fica visível se
// houver respiro no fim do conteúdo para rolar além dele. Por isso este
// componente junta as três coisas:
//   1. KeyboardAvoidingView (padding no iOS, height no Android);
//   2. ScrollView com keyboardShouldPersistTaps="handled" (toque em
//      botão funciona com o teclado aberto);
//   3. paddingBottom generoso no conteúdo (prop extraBottomPadding),
//      para o campo focado no fim sempre poder subir acima do teclado.
//
// Uso: troque <ScrollView ...> por <KeyboardAwareScrollView ...> com as
// mesmas props (style, contentContainerStyle, refreshControl etc.).

import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';

export default function KeyboardAwareScrollView({
  children,
  style,
  contentContainerStyle,
  extraBottomPadding = 160,
  keyboardVerticalOffset = 0,
  ...scrollViewProps
}) {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      <ScrollView
        style={[{ flex: 1 }, style]}
        contentContainerStyle={[
          contentContainerStyle,
          // Último da lista: garante o respiro mesmo se a tela já
          // definiu um paddingBottom menor.
          { paddingBottom: extraBottomPadding },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        {...scrollViewProps}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
