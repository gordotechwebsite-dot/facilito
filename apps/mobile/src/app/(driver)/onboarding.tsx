import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import type { ImagePickerAsset } from 'expo-image-picker';
import { router } from 'expo-router';
import { type ReactElement, useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { DRIVER_CITY_SLUGS, driverRegistrationSchema, STORAGE_BUCKETS } from '@facilito/shared';

import { FloatingButton, PrimaryButton } from '@/components/ui/buttons';
import { Card, Divider } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { pickImage, UploadTile } from '@/components/ui/upload-tile';
import { errorMessage } from '@/lib/format';
import { useSession } from '@/lib/session';
import { uploadImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

type DocKey = 'license_url' | 'soat_url' | 'tecno_url' | 'selfie_url';

const DOCS: { key: DocKey; title: string; subtitle: string; source: 'camera' | 'library' }[] = [
  {
    key: 'license_url',
    title: 'Licencia de conducción',
    subtitle: 'Foto legible, categoría A2',
    source: 'library',
  },
  { key: 'soat_url', title: 'SOAT', subtitle: 'Vigente', source: 'library' },
  {
    key: 'tecno_url',
    title: 'Revisión tecnomecánica',
    subtitle: 'Vigente (si aplica)',
    source: 'library',
  },
  { key: 'selfie_url', title: 'Selfie', subtitle: 'Rostro de frente, sin casco', source: 'camera' },
];

const ICON_COLOR = '#D4B886';

const STEPS: { icon: ReactElement; title: string; text: string }[] = [
  {
    icon: <FontAwesome5 name="motorcycle" size={18} color={ICON_COLOR} />,
    title: 'Tu moto',
    text: 'Marca, modelo, placa y color.',
  },
  {
    icon: <Ionicons name="document-text-outline" size={22} color={ICON_COLOR} />,
    title: 'Documentos',
    text: 'Licencia, SOAT, tecnomecánica y una selfie.',
  },
  {
    icon: <Ionicons name="time-outline" size={22} color={ICON_COLOR} />,
    title: 'Revisión',
    text: 'Verificamos tu cuenta en menos de 24 horas.',
  },
];

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/(passenger)');
}

function DriverIntro({ onContinue }: { onContinue: () => void }) {
  return (
    <Screen header={<FloatingButton icon="chevron-back" label="Atrás" onPress={goBack} />}>
      <View className="mt-6 mb-4 gap-3">
        <Text className="text-[13px] font-semibold uppercase tracking-wider text-champagne">
          Socio conductor
        </Text>
        <Text className="text-[30px] font-bold leading-9 text-white">
          Estás a punto de iniciar tu registro como socio conductor
        </Text>
        <Text className="text-[15px] leading-5 text-secondary">
          Ten a la mano lo siguiente. Toma unos cinco minutos.
        </Text>
      </View>

      <Card>
        {STEPS.map((step, i) => (
          <View key={step.title}>
            {i > 0 ? <Divider className="mx-4" /> : null}
            <View className="flex-row items-center gap-4 px-4 py-4">
              <View className="w-6 items-center">{step.icon}</View>
              <View className="flex-1 gap-0.5">
                <Text className="text-[16px] font-semibold text-white">{step.title}</Text>
                <Text className="text-[14px] text-secondary">{step.text}</Text>
              </View>
            </View>
          </View>
        ))}
      </Card>

      <PrimaryButton title="Continuar" className="mt-4" onPress={onContinue} />
    </Screen>
  );
}

export default function DriverOnboardingScreen() {
  const { session, driver, refresh } = useSession();
  const [started, setStarted] = useState(Boolean(driver));
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [cityId, setCityId] = useState(driver?.city_id ?? '');
  const [form, setForm] = useState({
    license_number: driver?.license_number ?? '',
    motorcycle_brand: driver?.motorcycle_brand ?? '',
    motorcycle_model: driver?.motorcycle_model ?? '',
    motorcycle_plate: driver?.motorcycle_plate ?? '',
    motorcycle_color: driver?.motorcycle_color ?? '',
    nequi_phone: driver?.nequi_phone ?? '',
    bre_b_key: driver?.bre_b_key ?? '',
  });
  const [assets, setAssets] = useState<Partial<Record<DocKey, ImagePickerAsset>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('cities')
      .select('id, name')
      .eq('is_active', true)
      .in('slug', DRIVER_CITY_SLUGS)
      .order('name')
      .then(({ data }) => {
        setCities(data ?? []);
        if (!cityId && data?.[0]) setCityId(data[0].id);
        else if (cityId && !data?.some((c) => c.id === cityId)) setCityId('');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    setError(null);
    const parsed = driverRegistrationSchema.safeParse({
      ...form,
      city_id: cityId,
      motorcycle_plate: form.motorcycle_plate.toUpperCase(),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos de la moto');
      return;
    }
    const missing = DOCS.filter((d) => !assets[d.key] && !driver?.[d.key]);
    if (missing.length) {
      setError(`Falta subir: ${missing.map((d) => d.title).join(', ')}`);
      return;
    }
    if (form.nequi_phone && !/^3\d{9}$/.test(form.nequi_phone)) {
      setError('El celular de Nequi debe tener 10 dígitos y empezar por 3');
      return;
    }
    setSaving(true);
    try {
      const userId = session!.user.id;
      const docs: Partial<Record<DocKey, string>> = {};
      for (const d of DOCS) {
        const asset = assets[d.key];
        if (asset)
          docs[d.key] = await uploadImage(
            STORAGE_BUCKETS.driverDocuments,
            userId,
            d.key.replace('_url', ''),
            asset,
          );
      }
      const row = {
        ...parsed.data,
        ...docs,
        nequi_phone: form.nequi_phone || null,
        bre_b_key: form.bre_b_key.trim() || null,
      };
      const { error: e } = driver
        ? await supabase.from('driver_profiles').update(row).eq('user_id', userId)
        : await supabase.from('driver_profiles').insert({ user_id: userId, ...row });
      if (e) throw e.code === '23505' ? new Error('Esa placa ya está registrada.') : e;
      await refresh();
      router.replace('/(driver)/review');
    } catch (e) {
      Alert.alert('No se pudo enviar', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (!started) return <DriverIntro onContinue={() => setStarted(true)} />;

  return (
    <Screen header={<FloatingButton icon="chevron-back" label="Atrás" onPress={goBack} />}>
      <View className="mb-2">
        <Text className="text-[30px] font-bold text-white">Conduce con Facilito</Text>
        <Text className="mt-1 text-[15px] text-secondary">
          Completa tus datos. Revisamos tu cuenta en menos de 24 horas.
        </Text>
      </View>

      <Card className="gap-3 p-4">
        <Text className="text-[13px] font-semibold uppercase tracking-wider text-secondary">
          Ciudad
        </Text>
        {cities.length ? (
          <Segmented
            value={cityId}
            onChange={setCityId}
            options={cities.map((c) => ({ value: c.id, label: c.name }))}
          />
        ) : null}
      </Card>

      <Card className="gap-3 p-4">
        <Text className="text-[13px] font-semibold uppercase tracking-wider text-secondary">
          Tu moto
        </Text>
        <TextField
          label="Marca"
          placeholder="Yamaha"
          value={form.motorcycle_brand}
          onChangeText={set('motorcycle_brand')}
        />
        <TextField
          label="Modelo"
          placeholder="FZ 2.0"
          value={form.motorcycle_model}
          onChangeText={set('motorcycle_model')}
        />
        <TextField
          label="Placa"
          placeholder="ABC12D"
          autoCapitalize="characters"
          maxLength={6}
          value={form.motorcycle_plate}
          onChangeText={set('motorcycle_plate')}
        />
        <TextField
          label="Color"
          placeholder="Negro"
          value={form.motorcycle_color}
          onChangeText={set('motorcycle_color')}
        />
        <TextField
          label="Número de licencia"
          placeholder="1049000000"
          keyboardType="number-pad"
          value={form.license_number}
          onChangeText={set('license_number')}
        />
      </Card>

      <Card>
        <Text className="px-4 pt-4 pb-1 text-[13px] font-semibold uppercase tracking-wider text-secondary">
          Documentos
        </Text>
        {DOCS.map((d, i) => (
          <View key={d.key}>
            {i > 0 ? <Divider className="mx-4" /> : null}
            <UploadTile
              title={d.title}
              subtitle={d.subtitle}
              uri={assets[d.key]?.uri}
              done={Boolean(driver?.[d.key])}
              onPress={async () => {
                const asset = await pickImage(d.source);
                if (asset) setAssets((a) => ({ ...a, [d.key]: asset }));
              }}
            />
          </View>
        ))}
      </Card>

      <Card className="gap-3 p-4">
        <Text className="text-[13px] font-semibold uppercase tracking-wider text-secondary">
          Cómo te pagan los pasajeros
        </Text>
        <TextField
          label="Celular Nequi (opcional)"
          placeholder="3001234567"
          keyboardType="number-pad"
          maxLength={10}
          value={form.nequi_phone}
          onChangeText={set('nequi_phone')}
        />
        <TextField
          label="Llave Bre-B (opcional)"
          placeholder="@tunombre o celular"
          autoCapitalize="none"
          value={form.bre_b_key}
          onChangeText={set('bre_b_key')}
        />
      </Card>

      {error ? <Text className="text-[14px] text-danger">{error}</Text> : null}
      <PrimaryButton title="Enviar a revisión" loading={saving} onPress={submit} />
    </Screen>
  );
}
