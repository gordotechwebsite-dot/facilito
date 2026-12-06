import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import type { ImagePickerAsset } from 'expo-image-picker';
import { router } from 'expo-router';
import { type ReactElement, useEffect, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';

import {
  DRIVER_CITY_SLUGS,
  type DriverDocumentKey,
  driverCitySchema,
  driverContactSchema,
  driverIdentitySchema,
  driverLicenseSchema,
  driverMotorcycleSchema,
  driverNameSchema,
  driverReferencesSchema,
  driverRegistrationSchema,
  type LicenseCategory,
  STORAGE_BUCKETS,
} from '@facilito/shared';

import { FloatingButton, PrimaryButton } from '@/components/ui/buttons';
import { Card, Divider } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { pickImage } from '@/components/ui/upload-tile';
import { ChoiceList, PhotoSlot, WizardStep } from '@/components/ui/wizard';
import { errorMessage } from '@/lib/format';
import { useSession } from '@/lib/session';
import { uploadImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

const ICON_COLOR = '#D4B886';

const INTRO_ITEMS: { icon: ReactElement; title: string; text: string }[] = [
  {
    icon: <Ionicons name="person-outline" size={22} color={ICON_COLOR} />,
    title: 'Tus datos',
    text: 'Nombre, cédula, teléfono, correo y dos referencias.',
  },
  {
    icon: <FontAwesome5 name="motorcycle" size={18} color={ICON_COLOR} />,
    title: 'Tu moto',
    text: 'Placa, marca, modelo, año y tu licencia A1 o A2.',
  },
  {
    icon: <Ionicons name="document-text-outline" size={22} color={ICON_COLOR} />,
    title: 'Documentos',
    text: 'Cédula, selfie con tu cédula, licencia, tarjeta de propiedad, SOAT, tecnomecánica y foto de la moto.',
  },
  {
    icon: <Ionicons name="shield-checkmark-outline" size={22} color={ICON_COLOR} />,
    title: 'Verificación',
    text: 'Validamos tu perfil y antecedentes antes de que recibas viajes o favores.',
  },
];

interface DocSpec {
  key: DriverDocumentKey;
  label: string;
  hint: string;
  facing: 'front' | 'back';
}

const DOCS: Record<DriverDocumentKey, DocSpec> = {
  id_front_url: {
    key: 'id_front_url',
    label: 'Cédula (frente)',
    hint: 'Completa y legible, sin reflejos',
    facing: 'back',
  },
  id_back_url: {
    key: 'id_back_url',
    label: 'Cédula (reverso)',
    hint: 'Completa y legible, sin reflejos',
    facing: 'back',
  },
  selfie_url: {
    key: 'selfie_url',
    label: 'Selfie con tu cédula',
    hint: 'Rostro descubierto y cédula junto a tu cara',
    facing: 'front',
  },
  license_url: {
    key: 'license_url',
    label: 'Licencia de conducción',
    hint: 'Vigente, categoría A1 o A2',
    facing: 'back',
  },
  property_card_url: {
    key: 'property_card_url',
    label: 'Tarjeta de propiedad',
    hint: 'Licencia de tránsito de la moto',
    facing: 'back',
  },
  soat_url: { key: 'soat_url', label: 'SOAT', hint: 'Vigente', facing: 'back' },
  tecno_url: {
    key: 'tecno_url',
    label: 'Revisión técnico-mecánica',
    hint: 'Vigente',
    facing: 'back',
  },
  motorcycle_photo_url: {
    key: 'motorcycle_photo_url',
    label: 'Foto de tu moto',
    hint: 'Actual, con la placa bien visible',
    facing: 'back',
  },
};

const EMPTY_FORM = {
  full_name: '',
  id_number: '',
  id_issue_date: '',
  contact_phone: '',
  email: '',
  city_id: '',
  motorcycle_plate: '',
  motorcycle_brand: '',
  motorcycle_model: '',
  motorcycle_year: '',
  motorcycle_color: '',
  license_number: '',
  license_category: '' as LicenseCategory | '',
  reference1_name: '',
  reference1_phone: '',
  reference2_name: '',
  reference2_phone: '',
  nequi_phone: '',
  bre_b_key: '',
};
type Form = typeof EMPTY_FORM;
type FieldErrors = Partial<Record<keyof Form, string>>;

interface StepSchema {
  safeParse(value: unknown): {
    success: boolean;
    error?: { issues: { path: PropertyKey[]; message: string }[] };
  };
}

type StepId =
  | 'name'
  | 'identity'
  | 'contact'
  | 'city'
  | 'motorcycle'
  | 'license'
  | 'id_photos'
  | 'selfie'
  | 'vehicle_docs'
  | 'motorcycle_photo'
  | 'references'
  | 'payments'
  | 'consent';

const STEP_IDS: StepId[] = [
  'name',
  'identity',
  'contact',
  'city',
  'motorcycle',
  'license',
  'id_photos',
  'selfie',
  'vehicle_docs',
  'motorcycle_photo',
  'references',
  'payments',
  'consent',
];

const STEP_SCHEMAS: Partial<Record<StepId, StepSchema>> = {
  name: driverNameSchema,
  identity: driverIdentitySchema,
  contact: driverContactSchema,
  city: driverCitySchema,
  motorcycle: driverMotorcycleSchema,
  license: driverLicenseSchema,
  references: driverReferencesSchema,
};

const STEP_DOCS: Partial<Record<StepId, DriverDocumentKey[]>> = {
  id_photos: ['id_front_url', 'id_back_url'],
  selfie: ['selfie_url'],
  license: ['license_url'],
  vehicle_docs: ['property_card_url', 'soat_url', 'tecno_url'],
  motorcycle_photo: ['motorcycle_photo_url'],
};

/** `DD/MM/AAAA` mientras se escribe. */
function maskDate(text: string) {
  const d = text.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join('/');
}

function toIsoDate(text: string) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return '';
  const [, dd, mm, yyyy] = m;
  const date = new Date(`${yyyy}-${mm}-${dd}T00:00:00`);
  return date.getDate() === Number(dd) && date.getMonth() + 1 === Number(mm)
    ? `${yyyy}-${mm}-${dd}`
    : '';
}

function fromIsoDate(iso: string | null | undefined) {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

function localPhone(phone: string | null | undefined) {
  return phone?.replace(/^\+57/, '') ?? '';
}

function values(form: Form) {
  return {
    ...form,
    id_issue_date: toIsoDate(form.id_issue_date),
    motorcycle_plate: form.motorcycle_plate.toUpperCase(),
  };
}

function fieldErrors(schema: StepSchema, form: Form): FieldErrors {
  const result = schema.safeParse(values(form));
  if (result.success || !result.error) return {};
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof Form;
    errors[key] ??= issue.message;
  }
  return errors;
}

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
          Ten a la mano lo siguiente. Toma unos diez minutos.
        </Text>
      </View>

      <Card>
        {INTRO_ITEMS.map((item, i) => (
          <View key={item.title}>
            {i > 0 ? <Divider className="mx-4" /> : null}
            <View className="flex-row items-center gap-4 px-4 py-4">
              <View className="w-6 items-center">{item.icon}</View>
              <View className="flex-1 gap-0.5">
                <Text className="text-[16px] font-semibold text-white">{item.title}</Text>
                <Text className="text-[14px] text-secondary">{item.text}</Text>
              </View>
            </View>
          </View>
        ))}
      </Card>

      <PrimaryButton title="Continuar" className="mt-4" onPress={onContinue} />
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

export default function DriverOnboardingScreen() {
  const { session, profile, driver, refresh } = useSession();
  const [started, setStarted] = useState(Boolean(driver));
  const [stepIndex, setStepIndex] = useState(0);
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState<Form>(() => ({
    ...EMPTY_FORM,
    full_name: profile?.full_name ?? '',
    id_number: driver?.id_number ?? '',
    id_issue_date: fromIsoDate(driver?.id_issue_date),
    contact_phone: localPhone(driver?.contact_phone ?? profile?.phone),
    email: driver?.email ?? session?.user.email ?? '',
    city_id: driver?.city_id ?? '',
    motorcycle_plate: driver?.motorcycle_plate ?? '',
    motorcycle_brand: driver?.motorcycle_brand ?? '',
    motorcycle_model: driver?.motorcycle_model ?? '',
    motorcycle_year: driver?.motorcycle_year ? String(driver.motorcycle_year) : '',
    motorcycle_color: driver?.motorcycle_color ?? '',
    license_number: driver?.license_number ?? '',
    license_category: driver?.license_category ?? '',
    reference1_name: driver?.reference1_name ?? '',
    reference1_phone: driver?.reference1_phone ?? '',
    reference2_name: driver?.reference2_name ?? '',
    reference2_phone: driver?.reference2_phone ?? '',
    nequi_phone: driver?.nequi_phone ?? '',
    bre_b_key: driver?.bre_b_key ?? '',
  }));
  const [assets, setAssets] = useState<Partial<Record<DriverDocumentKey, ImagePickerAsset>>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [stepError, setStepError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from('cities')
      .select('id, name')
      .eq('is_active', true)
      .in('slug', DRIVER_CITY_SLUGS)
      .order('name')
      .then(({ data }) => {
        setCities(data ?? []);
        setForm((f) =>
          f.city_id && !data?.some((c) => c.id === f.city_id) ? { ...f, city_id: '' } : f,
        );
      });
  }, []);

  const set = (key: keyof Form) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const field = (key: keyof Form) => ({
    value: form[key],
    onChangeText: set(key),
    error: errors[key],
  });

  const hasDoc = (key: DriverDocumentKey) => Boolean(assets[key] || driver?.[key]);

  const choosePhoto = (doc: DocSpec) => {
    const pick = async (source: 'camera' | 'library') => {
      const asset = await pickImage(source, doc.facing);
      if (asset) {
        setAssets((a) => ({ ...a, [doc.key]: asset }));
        setStepError(null);
      }
    };
    Alert.alert(doc.label, undefined, [
      { text: 'Tomar foto', onPress: () => void pick('camera') },
      { text: 'Elegir de la galería', onPress: () => void pick('library') },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const photo = (key: DriverDocumentKey) => (
    <PhotoSlot
      key={key}
      label={DOCS[key].label}
      hint={DOCS[key].hint}
      uri={assets[key]?.uri}
      sent={Boolean(driver?.[key])}
      onPress={() => choosePhoto(DOCS[key])}
    />
  );

  const submit = async () => {
    const parsed = driverRegistrationSchema.safeParse({
      ...values(form),
      data_consent_accepted: accepted,
    });
    if (!parsed.success) {
      setStepError(parsed.error.issues[0]?.message ?? 'Revisa tus datos');
      return;
    }
    setSaving(true);
    try {
      const userId = session!.user.id;
      const docs: Partial<Record<DriverDocumentKey, string>> = {};
      for (const key of Object.keys(DOCS) as DriverDocumentKey[]) {
        const asset = assets[key];
        if (asset)
          docs[key] = await uploadImage(
            STORAGE_BUCKETS.driverDocuments,
            userId,
            key.replace('_url', ''),
            asset,
          );
      }
      const { full_name, ...data } = parsed.data;
      const { error: nameError } = await supabase
        .from('profiles')
        .update({ full_name })
        .eq('id', userId);
      if (nameError) throw nameError;
      const row = {
        ...data,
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

  const stepId = STEP_IDS[stepIndex]!;
  const isLast = stepIndex === STEP_IDS.length - 1;

  const next = () => {
    setStepError(null);
    const schema = STEP_SCHEMAS[stepId];
    const found = schema ? fieldErrors(schema, form) : {};
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    const missing = (STEP_DOCS[stepId] ?? []).filter((key) => !hasDoc(key));
    if (missing.length) {
      setStepError(`Falta: ${missing.map((key) => DOCS[key].label).join(', ')}`);
      return;
    }
    if (stepId === 'payments' && form.nequi_phone && !/^3\d{9}$/.test(form.nequi_phone)) {
      setErrors({ nequi_phone: 'Celular de 10 dígitos que empiece por 3' });
      return;
    }
    if (isLast) {
      void submit();
      return;
    }
    setErrors({});
    setStepIndex((i) => i + 1);
  };

  const back = () => {
    setErrors({});
    setStepError(null);
    if (stepIndex === 0) setStarted(false);
    else setStepIndex((i) => i - 1);
  };

  const steps: Record<StepId, { title: string; subtitle?: string; body: ReactElement }> = {
    name: {
      title: '¿Cuál es tu nombre?',
      subtitle: 'Escríbelo tal como aparece en tu cédula.',
      body: (
        <TextField
          label="Nombre completo"
          placeholder="Nombres y apellidos"
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          {...field('full_name')}
        />
      ),
    },
    identity: {
      title: 'Tu documento de identidad',
      subtitle: 'Con la fecha de expedición consultamos tus antecedentes en las bases oficiales.',
      body: (
        <>
          <TextField
            label="Número de cédula"
            placeholder="1049000000"
            keyboardType="number-pad"
            maxLength={10}
            {...field('id_number')}
          />
          <TextField
            label="Fecha de expedición"
            placeholder="DD/MM/AAAA"
            keyboardType="number-pad"
            maxLength={10}
            {...field('id_issue_date')}
            onChangeText={(text) => set('id_issue_date')(maskDate(text))}
          />
        </>
      ),
    },
    contact: {
      title: '¿Cómo te contactamos?',
      subtitle: 'Te escribiremos aquí sobre el estado de tu solicitud.',
      body: (
        <>
          <TextField
            label="Teléfono"
            prefix="+57"
            placeholder="3001234567"
            keyboardType="phone-pad"
            maxLength={10}
            textContentType="telephoneNumber"
            {...field('contact_phone')}
          />
          <TextField
            label="Correo electrónico"
            placeholder="tucorreo@ejemplo.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            {...field('email')}
          />
        </>
      ),
    },
    city: {
      title: '¿En qué ciudad vas a conducir?',
      subtitle: 'Recibirás viajes y favores dentro de esa ciudad.',
      body: (
        <>
          <ChoiceList
            value={form.city_id}
            onChange={set('city_id')}
            options={cities.map((c) => ({ value: c.id, label: c.name }))}
          />
          {errors.city_id ? (
            <Text className="text-[13px] text-danger">{errors.city_id}</Text>
          ) : null}
        </>
      ),
    },
    motorcycle: {
      title: 'Cuéntanos de tu moto',
      subtitle: 'Los datos deben coincidir con la tarjeta de propiedad.',
      body: (
        <>
          <TextField
            label="Placa"
            placeholder="ABC12D"
            autoCapitalize="characters"
            maxLength={6}
            {...field('motorcycle_plate')}
          />
          <TextField label="Marca" placeholder="Yamaha" {...field('motorcycle_brand')} />
          <TextField label="Modelo" placeholder="FZ 2.0" {...field('motorcycle_model')} />
          <TextField
            label="Año"
            placeholder="2022"
            keyboardType="number-pad"
            maxLength={4}
            {...field('motorcycle_year')}
          />
          <TextField label="Color" placeholder="Negro" {...field('motorcycle_color')} />
        </>
      ),
    },
    license: {
      title: 'Tu licencia de conducción',
      subtitle: 'Debe estar vigente y ser categoría A1 o A2.',
      body: (
        <>
          <TextField
            label="Número de licencia"
            placeholder="1049000000"
            keyboardType="number-pad"
            {...field('license_number')}
          />
          <Text className="text-[13px] font-medium text-secondary">Categoría</Text>
          <ChoiceList
            value={form.license_category}
            onChange={set('license_category')}
            options={[
              { value: 'A1', label: 'A1', hint: 'Motos hasta 125 c.c.' },
              { value: 'A2', label: 'A2', hint: 'Motos de más de 125 c.c.' },
            ]}
          />
          {errors.license_category ? (
            <Text className="text-[13px] text-danger">{errors.license_category}</Text>
          ) : null}
          {photo('license_url')}
        </>
      ),
    },
    id_photos: {
      title: 'Fotos de tu cédula',
      subtitle: 'Toma las fotos sobre una superficie oscura y con buena luz.',
      body: (
        <>
          {photo('id_front_url')}
          {photo('id_back_url')}
        </>
      ),
    },
    selfie: {
      title: 'Una selfie con tu cédula',
      subtitle: 'Sostén tu cédula junto a tu rostro, sin casco, gafas ni gorra.',
      body: photo('selfie_url'),
    },
    vehicle_docs: {
      title: 'Documentos de la moto',
      subtitle: 'Fotos completas y legibles de documentos vigentes.',
      body: (
        <>
          {photo('property_card_url')}
          {photo('soat_url')}
          {photo('tecno_url')}
        </>
      ),
    },
    motorcycle_photo: {
      title: 'Una foto de tu moto',
      subtitle: 'Tómala hoy, de frente o de lado, con la placa bien visible.',
      body: photo('motorcycle_photo_url'),
    },
    references: {
      title: 'Tus referencias',
      subtitle: 'Dos personas que te conozcan y a las que podamos llamar.',
      body: (
        <>
          <Text className="text-[13px] font-semibold uppercase tracking-wider text-secondary">
            Referencia 1
          </Text>
          <TextField
            label="Nombre"
            placeholder="Nombre completo"
            autoCapitalize="words"
            {...field('reference1_name')}
          />
          <TextField
            label="Celular"
            placeholder="3001234567"
            keyboardType="phone-pad"
            maxLength={10}
            {...field('reference1_phone')}
          />
          <Text className="mt-2 text-[13px] font-semibold uppercase tracking-wider text-secondary">
            Referencia 2
          </Text>
          <TextField
            label="Nombre"
            placeholder="Nombre completo"
            autoCapitalize="words"
            {...field('reference2_name')}
          />
          <TextField
            label="Celular"
            placeholder="3001234567"
            keyboardType="phone-pad"
            maxLength={10}
            {...field('reference2_phone')}
          />
        </>
      ),
    },
    payments: {
      title: '¿Cómo te pagan los pasajeros?',
      subtitle: 'Opcional. Puedes agregarlo después desde tu perfil.',
      body: (
        <>
          <TextField
            label="Celular Nequi"
            placeholder="3001234567"
            keyboardType="number-pad"
            maxLength={10}
            {...field('nequi_phone')}
          />
          <TextField
            label="Llave Bre-B"
            placeholder="@tunombre o celular"
            autoCapitalize="none"
            {...field('bre_b_key')}
          />
        </>
      ),
    },
    consent: {
      title: 'Autoriza el tratamiento de tus datos y la verificación de antecedentes',
      body: (
        <>
          <Text className="text-[15px] leading-[22px] text-secondary">
            Autorizo de manera previa, expresa e informada a Facilito para el tratamiento de mis
            datos personales conforme a la Ley 1581 de 2012 (
            <LegalLink section="privacy">Política de Privacidad</LegalLink>) y los{' '}
            <LegalLink section="terms">Términos de Uso</LegalLink>. Así mismo, autorizo expresamente
            la consulta y verificación de mis antecedentes judiciales, medidas correctivas, procesos
            legales, historial de tránsito, comparendos y documentación del vehículo ante bases
            oficiales (Policía Nacional, RNMC, Rama Judicial, SIMIT y RUNT) y/o terceros
            autorizados.
          </Text>
          <Text className="text-[15px] leading-[22px] text-secondary">
            Confirmo que soy mayor de 18 años.
          </Text>
          <Text className="text-[15px] text-secondary">
            ¿Tienes menos de 18?{' '}
            <Text
              accessibilityRole="link"
              className="font-semibold text-white underline"
              onPress={() =>
                Alert.alert(
                  'Debes ser mayor de edad',
                  'Para ser socio conductor de Facilito necesitas tener 18 años o más. Puedes seguir usando la app como pasajero.',
                )
              }
            >
              Haz clic aquí
            </Text>
          </Text>
        </>
      ),
    },
  };

  const current = steps[stepId];

  return (
    <WizardStep
      key={stepId}
      step={stepIndex + 1}
      total={STEP_IDS.length}
      title={current.title}
      subtitle={current.subtitle}
      error={stepError}
      onBack={back}
      onNext={next}
      nextLabel={isLast ? 'Enviar solicitud' : 'Siguiente'}
      nextDisabled={isLast && !accepted}
      loading={saving}
      accessory={
        isLast ? (
          <View className="flex-row items-center justify-between">
            <Text className="text-[17px] font-medium text-white">Acepto</Text>
            <Switch
              accessibilityLabel="Acepto la autorización de tratamiento de datos"
              value={accepted}
              onValueChange={setAccepted}
              trackColor={{ false: '#2E2E2E', true: '#F5F3EE' }}
              thumbColor={accepted ? '#000000' : '#8E8E93'}
              ios_backgroundColor="#2E2E2E"
            />
          </View>
        ) : null
      }
    >
      {current.body}
    </WizardStep>
  );
}
