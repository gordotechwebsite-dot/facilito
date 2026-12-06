import { View, type ViewProps } from 'react-native';

export function Card({ className = '', ...props }: ViewProps & { className?: string }) {
  return <View className={`rounded-card border border-line bg-surface ${className}`} {...props} />;
}

export function Divider({ className = '' }: { className?: string }) {
  return <View className={`h-px bg-divider ${className}`} />;
}
