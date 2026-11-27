// This is a customized View to be used as a background for the Tab Bar.
// If you want a blur effect, you need to install expo-blur and use BlurView.
import { View } from 'react-native';

export default function TabBarBackground() {
    return (
        <View style={{ flex: 1, backgroundColor: 'white' }} />
    );
}
