import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { profileUpdateSchema } from '@facilito/shared';

import { PrimaryButton } from '@/components/ui/buttons';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { errorMessage } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export default function CompleteProfileScreen() {
  const { session, profile, refresh } = useSession();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone?.replace('+57', '') ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const parsed = profileUpdateSchema.safeParse({
      full_name: fullName,
      phone: profile?.phone ?? phone,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos');
      return;
    }
    setLoading(true);
    try {
      const { error: e } = await supabase
        .from('profiles')
        .update({ full_name: parsed.data.full_name, phone: parsed.data.phone })
        .eq('id', session!.user.id);
      if (e)
        throw e.code === '23505' ? new Error('Ese celular ya está registrado en otra cuenta.') : e;
      await refresh();
      router.replace('/');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <View className="mt-16 mb-6">
        <Text className="text-[32px] font-bold text-white">Completa tu perfil</Text>
        <Text className="mt-2 text-[16px] text-secondary">
          Tu conductor verá tu nombre y podrá llamarte.
        </Text>
      </View>
      <TextField
        label="Nombre completo"
        placeholder="Laura Gómez"
        autoComplete="name"
        textContentType="name"
        value={fullName}
        onChangeText={setFullName}
      />
      {!profile?.phone ? (
        <TextField
          label="Celular"
          prefix="+57"
          placeholder="300 000 0000"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
          maxLength={13}
        />
      ) : null}
      {error ? <Text className="text-[14px] text-danger">{error}</Text> : null}
      <PrimaryButton title="Continuar" loading={loading} onPress={save} />
    </Screen>
  );
}
