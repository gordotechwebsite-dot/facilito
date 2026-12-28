import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { phoneSchema } from '@facilito/shared';

import { PrimaryButton } from '@/components/ui/buttons';
import { Segmented } from '@/components/ui/segmented';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { errorMessage } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Method = 'phone' | 'email';

/** El código por SMS se activa cuando el proveedor (Twilio) esté configurado en Supabase. */
const SMS_ENABLED = process.env.EXPO_PUBLIC_SMS_ENABLED === 'true';

// Cuentas de supabase/seed.sql; los botones solo existen en desarrollo (Expo Go).
const DEMO_ACCOUNTS = {
  passenger: { email: 'pasajero@facilito.test', password: 'Facilito123!' },
  driver: { email: 'conductor@facilito.test', password: 'Facilito123!' },
} as const;

export default function SignInScreen() {
  const [method, setMethod] = useState<Method>(SMS_ENABLED ? 'phone' : 'email');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState<keyof typeof DEMO_ACCOUNTS | null>(null);
  const { profile } = useSession();

  const done = () => router.replace('/');

  // Se espera a que la sesión tenga el perfil con el modo elegido; si no, el inicio
  // redirige con el modo anterior.
  useEffect(() => {
    if (demoMode && profile?.active_mode === demoMode) router.replace('/');
  }, [demoMode, profile?.active_mode]);

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      const parsed = phoneSchema.safeParse(phone);
      if (!parsed.success) throw new Error('Escribe un celular colombiano válido (10 dígitos).');
      const { error: e } = await supabase.auth.signInWithOtp({ phone: parsed.data });
      if (e) throw e;
      setCodeSent(true);
    });

  const verifyCode = () =>
    run(async () => {
      const parsed = phoneSchema.parse(phone);
      const { error: e } = await supabase.auth.verifyOtp({
        phone: parsed,
        token: code.trim(),
        type: 'sms',
      });
      if (e) throw e;
      done();
    });

  const emailAuth = () =>
    run(async () => {
      const credentials = { email: email.trim().toLowerCase(), password };
      const { data, error: e } = creating
        ? await supabase.auth.signUp(credentials)
        : await supabase.auth.signInWithPassword(credentials);
      if (e) throw e;
      // Si el proyecto pide confirmar el correo, signUp no abre sesión todavía.
      if (!data.session) {
        setCreating(false);
        setNotice('Te enviamos un correo. Ábrelo para confirmar tu cuenta y luego inicia sesión.');
        return;
      }
      done();
    });

  const demoSignIn = (mode: keyof typeof DEMO_ACCOUNTS) =>
    run(async () => {
      const { data, error: e } = await supabase.auth.signInWithPassword(DEMO_ACCOUNTS[mode]);
      if (e) throw e;
      const { error: modeError } = await supabase
        .from('profiles')
        .update({ active_mode: mode })
        .eq('id', data.user.id);
      if (modeError) throw modeError;
      // Entrar de nuevo para que la sesión cargue el perfil ya con el modo elegido.
      await supabase.auth.signOut({ scope: 'local' });
      const { error: again } = await supabase.auth.signInWithPassword(DEMO_ACCOUNTS[mode]);
      if (again) throw again;
      setDemoMode(mode);
    });

  return (
    <Screen>
      <View className="mt-16 mb-8">
        <Text className="text-[40px] font-bold tracking-tight text-white">Facilito</Text>
        <Text className="mt-2 text-[17px] text-secondary">
          Tu moto en minutos en Tunja, Paipa, Duitama, Santa Rosa y Sogamoso.
        </Text>
      </View>

      {SMS_ENABLED ? (
        <Segmented
          value={method}
          onChange={(m) => {
            setMethod(m);
            setError(null);
          }}
          options={[
            { value: 'phone', label: 'Celular' },
            { value: 'email', label: 'Email' },
          ]}
        />
      ) : null}

      {method === 'phone' ? (
        <View className="gap-3">
          <TextField
            label="Número de celular"
            prefix="+57"
            placeholder="300 000 0000"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            value={phone}
            onChangeText={setPhone}
            editable={!codeSent}
            maxLength={13}
          />
          {codeSent ? (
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
          ) : null}
          {error ? <Text className="text-[14px] text-danger">{error}</Text> : null}
          <PrimaryButton
            title={codeSent ? 'Verificar código' : 'Enviar código'}
            loading={loading}
            disabled={codeSent ? code.trim().length !== 6 : phone.replace(/\D/g, '').length < 10}
            onPress={codeSent ? verifyCode : sendCode}
          />
          {codeSent ? (
            <PrimaryButton
              title="Cambiar número"
              variant="outline"
              onPress={() => {
                setCodeSent(false);
                setCode('');
              }}
            />
          ) : null}
        </View>
      ) : (
        <View className="gap-3">
          <TextField
            label="Email"
            placeholder="tu@correo.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            value={email}
            onChangeText={setEmail}
          />
          <TextField
            label="Contraseña"
            placeholder="Mínimo 6 caracteres"
            secureTextEntry
            autoComplete={creating ? 'new-password' : 'current-password'}
            textContentType={creating ? 'newPassword' : 'password'}
            value={password}
            onChangeText={setPassword}
          />
          {error ? <Text className="text-[14px] text-danger">{error}</Text> : null}
          {notice ? <Text className="text-[14px] text-success">{notice}</Text> : null}
          <PrimaryButton
            title={creating ? 'Crear cuenta' : 'Iniciar sesión'}
            loading={loading}
            disabled={!email.includes('@') || password.length < 6}
            onPress={emailAuth}
          />
          <PrimaryButton
            title={creating ? 'Ya tengo cuenta' : 'Crear una cuenta nueva'}
            variant="outline"
            onPress={() => setCreating((c) => !c)}
          />
        </View>
      )}

      {__DEV__ ? (
        <View className="mt-3 flex-row gap-3">
          <PrimaryButton
            title="Prueba pasajero"
            variant="gold"
            className="flex-1"
            loading={loading}
            onPress={() => demoSignIn('passenger')}
          />
          <PrimaryButton
            title="Prueba conductor"
            variant="gold"
            className="flex-1"
            loading={loading}
            onPress={() => demoSignIn('driver')}
          />
        </View>
      ) : null}

      <Text className="mt-4 text-center text-[12px] text-secondary">
        Al continuar aceptas los <LegalLink section="terms">Términos y Condiciones</LegalLink> y la{' '}
        <LegalLink section="privacy">Política de Privacidad</LegalLink> de Facilito.
      </Text>
    </Screen>
  );
}

function LegalLink({ section, children }: { section: 'terms' | 'privacy'; children: string }) {
  return (
    <Text
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/account/legal', params: { section } })}
      className="font-semibold text-white underline"
    >
      {children}
    </Text>
  );
}
