import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { DialogHost } from '@/components/Dialog';
import { SCENE_BG, Sky } from '@/components/Sky';
import { LockGate } from '@/components/lock/LockGate';
import { ResearchOverlay } from '@/components/ResearchOverlay';
import { colors } from '@/theme';
import { getSecret, KEYS } from '@/lib/secure';
import { useSettings } from '@/store/settings';
import { usePortfolio } from '@/store/portfolio';
import { usePortfolioFile } from '@/store/portfolioFile';
import { useSync } from '@/store/sync';

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: SCENE_BG,
    card: colors.surface,
    border: colors.border,
    text: colors.text,
    primary: colors.accent,
  },
};

export default function RootLayout() {
  useEffect(() => {
    // Cross-device sync: waits for stored holdings to load, then keeps them in
    // step with the other devices. A no-op until sync is turned on.
    useSync.getState().start();

    // Your holdings published (encrypted) in the repo: load them if this
    // device has the password, or let the Portfolio screen offer to unlock.
    usePortfolioFile.getState().check();

    // Mirror key presence (not key material) into settings so UI can react.
    (async () => {
      const [finnhub, anthropic, twelveData] = await Promise.all([
        getSecret(KEYS.finnhub),
        getSecret(KEYS.anthropic),
        getSecret(KEYS.twelveData),
      ]);
      useSettings.getState().set({
        hasFinnhubKey: !!finnhub,
        hasAnthropicKey: !!anthropic,
        hasTwelveDataKey: !!twelveData,
      });
    })();
  }, []);

  // The holdings already here are charted as if held all along; anything
  // added later counts from its own buy date. Settled once, after both stores
  // have loaded and there are holdings to go by.
  useEffect(() => {
    const settle = () => {
      if (!useSettings.persist.hasHydrated() || !usePortfolio.persist.hasHydrated()) return;
      if (useSettings.getState().fullHistoryUntil) return;
      const ps = usePortfolio.getState().positions;
      if (!ps.length) return;
      const latest = ps.reduce((m, p) => (p.buyDate > m ? p.buyDate : m), ps[0].buyDate);
      useSettings.getState().set({ fullHistoryUntil: latest });
    };
    settle();
    const stops = [
      useSettings.persist.onFinishHydration(settle),
      usePortfolio.persist.onFinishHydration(settle),
      usePortfolio.subscribe(settle),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Sky />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: SCENE_BG },
          headerTitleStyle: { color: colors.text, fontWeight: '700', fontSize: 18 },
          headerTintColor: colors.accent,
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: SCENE_BG },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="company/[symbol]" options={{ title: 'Company' }} />
        <Stack.Screen name="holding/[symbol]" options={{ title: 'Holding' }} />
        <Stack.Screen name="folder/[id]" options={{ title: 'Folder' }} />
        <Stack.Screen name="research/[symbol]" options={{ title: 'Deep research' }} />
        <Stack.Screen name="alerts" options={{ title: 'Alerts' }} />
        <Stack.Screen name="analytics" options={{ title: 'Analytics' }} />
        <Stack.Screen name="market-map" options={{ title: 'Market map' }} />
        <Stack.Screen
          name="add-position"
          options={{ presentation: 'modal', title: 'Add position' }}
        />
        <Stack.Screen
          name="import-portfolio"
          options={{ presentation: 'modal', title: 'Import portfolio' }}
        />
      </Stack>
      {/* App-wide so a run stays visible across tabs, and so confirmations
          work everywhere (RN's Alert is a no-op on web). */}
      <ResearchOverlay />
      <DialogHost />
      {/* Last, and over everything: the passcode. */}
      <LockGate />
    </ThemeProvider>
  );
}
