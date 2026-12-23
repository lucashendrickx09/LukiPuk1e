import React, { Ref, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { StageHandle } from '@/components/lock/stage';
import { colors } from '@/theme';

/** Native builds: a still glow behind the pad, and a plain fade into the app. */
export function RuneStage({ ref }: { ref: Ref<StageHandle>; still: boolean }) {
  useImperativeHandle(ref, () => ({ spark: () => {}, enter: () => Promise.resolve(false) }), []);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="lock-glow" cx="50%" cy="8%" r="60%">
            <Stop offset="0" stopColor={colors.green} stopOpacity={0.22} />
            <Stop offset="1" stopColor={colors.green} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#lock-glow)" />
      </Svg>
    </View>
  );
}
