import type { ImagePickerAsset } from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import {
  COMPANY_PAYMENT_ACCOUNTS,
  formatCOP,
  STORAGE_BUCKETS,
  walletTopupSchema,
  type WalletTransaction,
} from '@facilito/shared';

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

const tabular = { fontVariant: ['tabular-nums' as const] };
const STATUS = { pending: 'En revisión', approved: 'Aprobada', rejected: 'Rechazada' } as const;

export default function TopupScreen() {
  const { session, driver, refresh } = useSession();
  const [method, setMethod] = useState<'nequi' | 'bre_b'>('nequi');
  const [amount, setAmount] = useState('20000');
  const [reference, setReference] = useState('');
  const [receipt, setReceipt] = useState<ImagePickerAsset | null>(null);
  const [history, setHistory] = useState<WalletTransaction[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const account = COMPANY_PAYMENT_ACCOUNTS[method];

  const fetchHistory = useCallback(async () => {
    if (!session) return [];
    const { data } = await supabase
      .from('wallet_transactions')
      .select('*')
      .eq('driver_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(8);
    return data ?? [];
  }, [session]);

  const loadHistory = useCallback(() => fetchHistory().then(setHistory), [fetchHistory]);

  useEffect(() => {
    let cancelled = false;
    fetchHistory().then((rows) => !cancelled && setHistory(rows));
    return () => {
      cancelled = true;
    };
  }, [fetchHistory]);

  const submit = async () => {
    setError(null);
    const parsed = walletTopupSchema.safeParse({
      amount: Number(amount.replace(/\D/g, '')),
      payment_method: method,
      payment_reference: reference,
      receipt_url: receipt ? 'pendiente' : '',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos');
      return;
    }
    setSaving(true);
    try {
      const receiptPath = await uploadImage(
        STORAGE_BUCKETS.paymentReceipts,
        session!.user.id,
        'recarga',
        receipt!,
      );
      const { error: e } = await supabase.from('wallet_transactions').insert({
        driver_id: session!.user.id,
        type: 'credit_topup',
        amount: parsed.data.amount,
        payment_method: method,
        payment_reference: parsed.data.payment_reference,
        receipt_url: receiptPath,
      });
      if (e) throw e;
      setReference('');
      setReceipt(null);
      await Promise.all([loadHistory(), refresh()]);
      Alert.alert(
        'Recarga enviada',
        'Revisaremos tu comprobante y sumaremos los créditos a tu saldo.',
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      header={<FloatingButton icon="chevron-back" label="Atrás" onPress={() => router.back()} />}
    >
      <Card className="items-center gap-1 py-6">
        <Text className="text-[13px] font-semibold uppercase tracking-wider text-secondary">
          Saldo de créditos
        </Text>
        <Text className="text-[40px] font-semibold text-champagne" style={tabular}>
          {formatCOP(Number(driver?.credit_balance ?? 0))}
        </Text>
      </Card>

      <Card className="gap-4 p-4">
        <Text className="text-[13px] font-semibold uppercase tracking-wider text-secondary">
          1. Transfiere a Facilito
        </Text>
        <Segmented
          value={method}
          onChange={setMethod}
          options={[
            { value: 'nequi', label: 'Nequi' },
            { value: 'bre_b', label: 'Bre-B' },
          ]}
        />
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-[13px] text-secondary">
              {account.label} · {account.holder}
            </Text>
            <Text className="text-[22px] font-semibold text-white" style={tabular} selectable>
              {account.account}
            </Text>
          </View>
          <Pressable
            onPress={() => void Clipboard.setStringAsync(account.account)}
            className="rounded-full border border-floating-line px-3 py-1.5 active:opacity-60"
          >
            <Text className="text-[13px] font-medium text-white">Copiar</Text>
          </Pressable>
        </View>
      </Card>

      <Card className="gap-3 p-4">
        <Text className="text-[13px] font-semibold uppercase tracking-wider text-secondary">
          2. Envía el comprobante
        </Text>
        <TextField
          label="Valor recargado"
          prefix="$"
          keyboardType="number-pad"
          value={amount}
          onChangeText={setAmount}
          style={tabular}
        />
        <TextField
          label="Referencia o número de aprobación"
          placeholder="M1234567"
          autoCapitalize="characters"
          value={reference}
          onChangeText={setReference}
        />
        <View className="-mx-4">
          <UploadTile
            title="Comprobante"
            subtitle="Captura de pantalla del pago"
            uri={receipt?.uri}
            onPress={async () => setReceipt(await pickImage('library'))}
          />
        </View>
        {error ? <Text className="text-[14px] text-danger">{error}</Text> : null}
        <PrimaryButton title="Enviar recarga" variant="gold" loading={saving} onPress={submit} />
      </Card>

      {history.length ? (
        <Card>
          <Text className="px-4 pt-4 pb-2 text-[13px] font-semibold uppercase tracking-wider text-secondary">
            Movimientos
          </Text>
          {history.map((t, i) => (
            <View key={t.id}>
              {i > 0 ? <Divider className="mx-4" /> : null}
              <View className="flex-row items-center justify-between px-4 py-3">
                <View>
                  <Text className="text-[15px] text-white">
                    {t.type === 'credit_topup'
                      ? 'Recarga'
                      : t.type === 'commission_deduction'
                        ? 'Comisión de viaje'
                        : t.type === 'bonus'
                          ? 'Bono'
                          : 'Ajuste'}
                  </Text>
                  <Text className="text-[12px] text-secondary">
                    {new Date(t.created_at).toLocaleDateString('es-CO')} · {STATUS[t.status]}
                  </Text>
                </View>
                <Text
                  className={`text-[15px] font-semibold ${Number(t.amount) < 0 ? 'text-secondary' : 'text-champagne'}`}
                  style={tabular}
                >
                  {Number(t.amount) > 0 ? '+' : ''}
                  {formatCOP(Number(t.amount))}
                </Text>
              </View>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
