import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { profileUpdateSchema } from '@facilito/shared';

import { AccountScreen } from '@/components/account-screen';
import { PrimaryButton } from '@/components/ui/buttons';
import { TextField } from '@/components/ui/text-field';
import { errorMessage } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export default function PersonalInfoScreen() {
  const { session, profile, refresh } = useSession();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const parsed = profileUpdateSchema.safeParse({ full_name: fullName, phone: profile?.phone });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos');
      return;
    }
    setLoading(true);
    try {
      const { error: e } = await supabase
        .from('profiles')
        .update({ full_name: parsed.data.full_name })
        .eq('id', session!.user.id);
      if (e) throw e;
      await refresh();
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AccountScreen title="Información personal">
      <TextField
        label="Nombre completo"
        autoComplete="name"
        textContentType="name"
        value={fullName}
        onChangeText={setFullName}
      />
      <TextField label="Celular" value={profile?.phone ?? 'Sin celular'} editable={false} />
      <TextField label="Correo" value={session?.user.email || 'Sin correo'} editable={false} />
      <Text className="px-1 text-[13px] text-secondary">
        Para cambiar tu celular o correo escríbenos desde Soporte.
      </Text>
      {error ? <Text className="text-[14px] text-danger">{error}</Text> : null}
      <PrimaryButton title="Guardar cambios" loading={loading} onPress={save} />
    </AccountScreen>
  );
}
