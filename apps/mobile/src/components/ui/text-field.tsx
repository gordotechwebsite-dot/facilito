import { Text, TextInput, View, type TextInputProps } from 'react-native';

export function TextField({
  label,
  error,
  prefix,
  ...props
}: TextInputProps & { label: string; error?: string; prefix?: string }) {
  return (
    <View className="gap-1.5">
      <Text className="text-[13px] font-medium text-secondary">{label}</Text>
      <View
        className={`h-14 flex-row items-center rounded-2xl border bg-black px-4 ${error ? 'border-danger' : 'border-line'}`}
      >
        {prefix ? <Text className="mr-2 text-[17px] text-secondary">{prefix}</Text> : null}
        <TextInput
          placeholderTextColor="#525252"
          selectionColor="#D4B886"
          keyboardAppearance="dark"
          className="flex-1 text-[17px] text-white"
          {...props}
        />
      </View>
      {error ? <Text className="text-[13px] text-danger">{error}</Text> : null}
    </View>
  );
}
