// App.js
import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ObraProvider } from './src/context/ObraContext';
import { MaterialProvider } from './src/context/MaterialContext';
import AppNavigator from './src/navigation/AppNavigator';

export default function App() {
  return (
    // GestureHandlerRootView é obrigatório para react-native-gesture-handler funcionar corretamente
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ObraProvider>
        <MaterialProvider>
          <AppNavigator />
          <StatusBar style="light" />
        </MaterialProvider>
      </ObraProvider>
    </GestureHandlerRootView>
  );
}