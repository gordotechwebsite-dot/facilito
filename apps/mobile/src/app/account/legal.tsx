import { useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, Text, View } from 'react-native';

import { AccountScreen } from '@/components/account-screen';
import { Card, Divider } from '@/components/ui/card';
import {
  LEGAL_COMPANY,
  LEGAL_INTRO,
  LEGAL_LAST_UPDATED,
  LEGAL_SECTIONS,
  type LegalBlock,
} from '@/lib/legal';

/** Texto con tramos `**negrilla**`. */
function Rich({ text, className }: { text: string; className: string }) {
  return (
    <Text className={className}>
      {text.split('**').map((part, i) =>
        i % 2 === 1 ? (
          <Text key={i} className="font-semibold text-white">
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (block.type === 'h') {
    return <Text className="mt-1 text-[15px] font-semibold text-white">{block.text}</Text>;
  }
  if (block.type === 'li') {
    const nested = block.level === 2;
    return (
      <View className={`flex-row gap-2 ${nested ? 'pl-5' : ''}`}>
        <Text className="text-[14px] leading-5 text-secondary">{nested ? '◦' : '•'}</Text>
        <Rich text={block.text} className="flex-1 text-[14px] leading-5 text-secondary" />
      </View>
    );
  }
  return <Rich text={block.text} className="text-[14px] leading-5 text-secondary" />;
}

const SECTION_TITLES = { terms: 'Términos de Uso', privacy: 'Política de Privacidad' } as const;

export default function LegalScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const only = section === 'terms' || section === 'privacy' ? section : null;
  const sections = only
    ? LEGAL_SECTIONS.filter((s) => (only === 'privacy' ? s.id === 'privacy' : s.id !== 'privacy'))
    : LEGAL_SECTIONS;
  return (
    <AccountScreen title={only ? SECTION_TITLES[only] : 'Términos y condiciones'}>
      <View className="gap-2 px-1">
        <Text className="text-[24px] font-bold text-white">Información Legal de Facilito</Text>
        <Rich text={LEGAL_INTRO} className="text-[14px] leading-5 text-secondary" />
        <Text className="text-[13px] italic text-secondary">
          Última actualización: {LEGAL_LAST_UPDATED}
        </Text>
      </View>
      {sections.map((section) => (
        <Card key={section.title}>
          <Text className="px-4 py-3 text-[16px] font-semibold text-white">{section.title}</Text>
          <Divider />
          <View className="gap-2.5 px-4 py-3">
            {section.blocks.map((block, i) => (
              <Block key={i} block={block} />
            ))}
          </View>
        </Card>
      ))}
      <Pressable
        onPress={() => Linking.openURL(`mailto:${LEGAL_COMPANY.email}`)}
        accessibilityRole="link"
        className="items-center py-2 active:opacity-60"
      >
        <Text className="text-[14px] font-semibold text-white underline">
          {LEGAL_COMPANY.email}
        </Text>
      </Pressable>
    </AccountScreen>
  );
}
