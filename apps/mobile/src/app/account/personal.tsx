import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { phoneSchema, profileUpdateSchema } from '@facilito/shared';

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
  const verified = Boolean(profile?.phone && profile.phone_verified_at);
  const [phone, setPhone] = useState(profile?.phone?.replace('+57', '') ?? '');
  const [codeFor, setCodeFor] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const smsError = (e: unknown) => {
    const msg = errorMessage(e);
    return /sms|provider|twilio/i.test(msg)
      ? 'La verificación por SMS estará disponible muy pronto.'
      : msg;
  };

  const sendCode = async () => {
    setPhoneError(null);
    const parsed = phoneSchema.safeParse(phone);
    if (!parsed.success) {
      setPhoneError(parsed.error.issues[0]?.message ?? 'Revisa el número');
      return;
    }
    setVerifying(true);
    try {
      const { data, error: e } = await supabase.auth.updateUser({ phone: parsed.data });
      if (e) throw e;
      // Si Auth no pide confirmación por SMS, el número ya quedó confirmado.
      if (data.user.phone_confirmed_at && `+${data.user.phone}` === parsed.data) {
        await refresh();
        return;
      }
      setCodeFor(parsed.data);
      setCode('');
    } catch (e) {
      setPhoneError(smsError(e));
    } finally {
      setVerifying(false);
    }
  };

  const confirmCode = async () => {
    if (!codeFor) return;
    setPhoneError(null);
    setVerifying(true);
    try {
      const { error: e } = await supabase.auth.verifyOtp({
        phone: codeFor,
        token: code.trim(),
        type: 'phone_change',
      });
      if (e) throw e;
      setCodeFor(null);
      await refresh();
    } catch (e) {
      setPhoneError(smsError(e));
    } finally {
      setVerifying(false);
    }
  };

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
      <View className="gap-2">
        <TextField
          label="Celular"
          placeholder="300 000 0000"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          value={verified ? (profile?.phone ?? '') : phone}
          onChangeText={setPhone}
          editable={!verified && !codeFor}
        />
        {verified ? (
          <Text className="px-1 text-[13px] font-semibold text-success">✓ Celular verificado</Text>
        ) : codeFor ? (
          <>
            <TextField
              label="Código de 6 dígitos"
              placeholder="000000"
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              value={code}
              onChangeText={setCode}
              maxLength={6}
            />
            <Text className="px-1 text-[13px] text-secondary">Te enviamos un SMS a {codeFor}.</Text>
            {phoneError ? <Text className="text-[14px] text-danger">{phoneError}</Text> : null}
            <PrimaryButton
              title="Confirmar código"
              variant="gold"
              loading={verifying}
              disabled={code.trim().length !== 6}
              onPress={confirmCode}
            />
            <PrimaryButton
              title="Cambiar número"
              variant="outline"
              onPress={() => setCodeFor(null)}
            />
          </>
        ) : (
          <>
            <Text className="px-1 text-[13px] text-secondary">
              Sin verificar. Verifícalo para que tu conductor o pasajero sepa que es real.
            </Text>
            {phoneError ? <Text className="text-[14px] text-danger">{phoneError}</Text> : null}
            <PrimaryButton
              title="Verificar celular"
              variant="outline"
              loading={verifying}
              disabled={phone.replace(/\D/g, '').length < 10}
              onPress={sendCode}
            />
          </>
        )}
      </View>
      <TextField label="Correo" value={session?.user.email || 'Sin correo'} editable={false} />
      <Text className="px-1 text-[13px] text-secondary">
        Para cambiar tu correo escríbenos desde Soporte.
      </Text>
      {error ? <Text className="text-[14px] text-danger">{error}</Text> : null}
      <PrimaryButton title="Guardar cambios" loading={loading} onPress={save} />
    </AccountScreen>
  );
}
