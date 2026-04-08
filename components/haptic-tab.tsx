import * as Haptics from 'expo-haptics';
import { Platform, TouchableOpacity } from 'react-native';

export function HapticTab(props: any) {
  return (
    <TouchableOpacity
      {...props}
      onPressIn={(ev) => {
        if (Platform.OS === 'ios') {
          // Add a soft haptic feedback when pressing down on the tabs.
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        props.onPressIn?.(ev);
      }}
      activeOpacity={0.7}
    />
  );
}
