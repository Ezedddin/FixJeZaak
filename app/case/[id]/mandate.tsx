import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, FileSignature, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button, Card, ConfirmationModal, ScreenHeader } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/constants/theme';
import type { MandateDetails } from '@/services/backendClient';
import { mandateService, mandateShareText } from '@/services/mandateService';
import { useAuthStore } from '@/store/authStore';
import { selectCaseById, useCasesStore } from '@/store/casesStore';
import { useSettingsStore } from '@/store/settingsStore';
import { formatDate } from '@/utils/format';

type Step = 'form' | 'sign';

/** "15-03-1990" → "1990-03-15"; undefined when empty, null when invalid. */
function parseBirthDate(input: string): string | undefined | null {
  const value = input.trim();
  if (!value) return undefined;
  const match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(value);
  if (!match) return null;
  const [, d, m, y] = match;
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || !date.toISOString().startsWith(iso) || date > new Date()) return null;
  return iso;
}

function isoToDutch(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

export default function MandateScreen() {
  const router = useRouter();
  const { id, file } = useLocalSearchParams<{ id: string; file?: string }>();
  const fileAfterSigning = file === '1';
  const legalCase = useCasesStore((state) => selectCaseById(state.cases, id));
  const setMandate = useCasesStore((state) => state.setMandate);
  const revokeMandate = useCasesStore((state) => state.revokeMandate);
  const markFilingRequested = useCasesStore((state) => state.markFilingRequested);
  const userName = useAuthStore((state) => state.user?.name);
  const savedDetails = useSettingsStore((state) => state.mandateDetails);
  const setMandateDetails = useSettingsStore((state) => state.setMandateDetails);

  const doc = legalCase?.generatedDocument;
  const [fullName, setFullName] = useState(savedDetails?.fullName ?? (userName && userName !== 'Gast' ? userName : ''));
  const [birthDate, setBirthDate] = useState(isoToDutch(savedDetails?.dateOfBirth));
  const [address, setAddress] = useState(savedDetails?.address ?? '');
  const [postcode, setPostcode] = useState(savedDetails?.postcode ?? '');
  const [city, setCity] = useState(savedDetails?.city ?? '');
  const [authority, setAuthority] = useState(doc?.recipient ?? legalCase?.counterparty ?? '');
  const [subject, setSubject] = useState(doc?.subject ?? legalCase?.title ?? '');
  const [reference, setReference] = useState(doc?.reference ?? '');

  const [step, setStep] = useState<Step>('form');
  const [previewText, setPreviewText] = useState('');
  const [signatureName, setSignatureName] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  if (!legalCase) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Zaak niet gevonden" />
      </View>
    );
  }
  const caseId = legalCase.id;
  const backendCaseId = legalCase.backendCaseId;

  function collectDetails(): MandateDetails | null {
    const dateOfBirth = parseBirthDate(birthDate);
    if (!fullName.trim() || !address.trim() || !postcode.trim() || !city.trim() || !authority.trim() || !subject.trim()) {
      setError('Vul alle verplichte velden in.');
      return null;
    }
    if (!/^\d{4}\s?[A-Za-z]{2}$/.test(postcode.trim())) {
      setError('Vul een geldige postcode in, bijvoorbeeld 1234 AB.');
      return null;
    }
    if (dateOfBirth === null) {
      setError('Vul je geboortedatum in als DD-MM-JJJJ, of laat het veld leeg.');
      return null;
    }
    return {
      fullName: fullName.trim(),
      dateOfBirth,
      address: address.trim(),
      postcode: postcode.trim(),
      city: city.trim(),
      authority: authority.trim(),
      subject: subject.trim(),
      reference: reference.trim() || undefined,
    };
  }

  async function handlePreview() {
    setError(null);
    const details = collectDetails();
    if (!details) return;
    setBusy(true);
    const result = await mandateService.preview(backendCaseId, details);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setPreviewText(result.value);
    setStep('sign');
  }

  async function handleSign() {
    setError(null);
    const details = collectDetails();
    if (!details) return;
    setBusy(true);
    const result = await mandateService.sign(backendCaseId, details, signatureName.trim());
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      return;
    }
    setMandate(caseId, result.value);
    setMandateDetails({
      fullName: details.fullName,
      dateOfBirth: details.dateOfBirth,
      address: details.address,
      postcode: details.postcode,
      city: details.city,
    });

    if (fileAfterSigning) {
      const filing = await mandateService.requestFiling(backendCaseId, doc?.backendActionId);
      setBusy(false);
      if (!filing.ok) {
        // The mandate is signed; only the filing request failed. The case
        // screen offers to try again.
        setError(`Je machtiging is ondertekend, maar: ${filing.message}`);
        return;
      }
      markFilingRequested(caseId);
    } else {
      setBusy(false);
    }
    router.replace({ pathname: '/case/[id]', params: { id: caseId } });
  }

  async function handleRevoke() {
    if (!legalCase?.mandate) return;
    setBusy(true);
    const result = await mandateService.revoke(backendCaseId, legalCase.mandate.id);
    setBusy(false);
    setConfirmRevoke(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    revokeMandate(caseId);
  }

  // ── An active mandate: show it ─────────────────────────────────────────
  const mandate = legalCase.mandate;
  if (mandate) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Machtiging" subtitle={legalCase.title} />
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Card style={styles.statusCard}>
            <ShieldCheck size={20} color={colors.success} strokeWidth={2} />
            <View style={{ flex: 1 }}>
              <Text style={styles.statusTitle}>Actief</Text>
              <Text style={styles.statusText}>
                Ondertekend op {formatDate(mandate.signedAt)}. FixJeZaak mag namens jou bezwaar maken bij{' '}
                {mandate.authority}.
              </Text>
            </View>
          </Card>

          <Card style={styles.textCard}>
            <Text style={styles.mandateText}>{mandate.text}</Text>
            <Text style={styles.code}>Verificatiecode: {mandate.verificationCode}</Text>
          </Card>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button
            label="Deel machtiging"
            variant="secondary"
            onPress={() =>
              void Share.share({ title: 'Machtiging', message: mandateShareText(mandate) }).catch(() => undefined)
            }
          />
          <Button label="Machtiging intrekken" variant="ghost" onPress={() => setConfirmRevoke(true)} />
        </ScrollView>

        <ConfirmationModal
          visible={confirmRevoke}
          title="Machtiging intrekken"
          description={
            legalCase.filingRequestedAt
              ? 'FixJeZaak mag dan niet meer namens jou optreden. Je aanvraag om het bezwaar in te dienen wordt ook ingetrokken, als het nog niet is verstuurd.'
              : 'FixJeZaak mag dan niet meer namens jou optreden in deze zaak.'
          }
          confirmLabel="Intrekken"
          destructive
          loading={busy}
          onConfirm={() => void handleRevoke()}
          onCancel={() => setConfirmRevoke(false)}
        />
      </View>
    );
  }

  // ── Step 2: read and sign ──────────────────────────────────────────────
  if (step === 'sign') {
    const canSign = consent && signatureName.trim().length >= 2 && !busy;
    return (
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader
          title="Lees en onderteken"
          subtitle="Dit is de machtiging zoals hij wordt vastgelegd."
          onBack={() => setStep('form')}
        />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card style={styles.textCard}>
            <Text style={styles.mandateText}>{previewText}</Text>
          </Card>

          <Field
            label="Typ je volledige naam om te ondertekenen"
            value={signatureName}
            onChangeText={setSignatureName}
            placeholder={fullName}
            autoCapitalize="words"
          />

          <Pressable
            style={styles.consentRow}
            onPress={() => setConsent((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
          >
            <View style={[styles.checkbox, consent && styles.checkboxChecked]}>
              {consent ? <Check size={14} color={colors.onPrimary} strokeWidth={3} /> : null}
            </View>
            <Text style={styles.consentText}>
              Ik heb de machtiging gelezen en geef FixJeZaak toestemming om namens mij op te treden zoals
              hierboven beschreven.
            </Text>
          </Pressable>

          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label={fileAfterSigning ? 'Onderteken en laat indienen' : 'Onderteken machtiging'}
            icon={FileSignature}
            onPress={() => void handleSign()}
            loading={busy}
            disabled={!canSign}
          />
          <Text style={styles.footnote}>
            We leggen vast wanneer en vanaf welk apparaat je ondertekent, zodat we kunnen aantonen dat jij
            deze machtiging hebt gegeven.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Step 1: details ────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title="Machtiging geven"
        subtitle="Hiermee mag FixJeZaak namens jou bezwaar maken in deze zaak."
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.explainCard}>
          <Text style={styles.explainTitle}>Wat betekent dit?</Text>
          <Text style={styles.explainText}>
            • Een jurist van FixJeZaak dient je goedgekeurde bezwaar in en handelt de reacties af.{'\n'}• De
            machtiging geldt alleen voor deze zaak.{'\n'}• Je kunt hem altijd intrekken.
          </Text>
        </Card>

        <Text style={styles.sectionTitle}>Jouw gegevens</Text>
        <Field label="Volledige naam (zoals in je paspoort)" value={fullName} onChangeText={setFullName} autoCapitalize="words" />
        <Field label="Geboortedatum (optioneel)" value={birthDate} onChangeText={setBirthDate} placeholder="DD-MM-JJJJ" keyboardType="numbers-and-punctuation" />
        <Field label="Straat en huisnummer" value={address} onChangeText={setAddress} autoCapitalize="words" />
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Field label="Postcode" value={postcode} onChangeText={setPostcode} placeholder="1234 AB" autoCapitalize="characters" />
          </View>
          <View style={{ flex: 1.4 }}>
            <Field label="Plaats" value={city} onChangeText={setCity} autoCapitalize="words" />
          </View>
        </View>

        <Text style={styles.sectionTitle}>Waarvoor</Text>
        <Field label="Instantie" value={authority} onChangeText={setAuthority} placeholder="Bijvoorbeeld CJIB" />
        <Field label="Waar gaat het bezwaar over?" value={subject} onChangeText={setSubject} />
        <Field label="Kenmerk (optioneel)" value={reference} onChangeText={setReference} autoCapitalize="characters" />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Bekijk machtiging" onPress={() => void handlePreview()} loading={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  ...inputProps
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: 'numbers-and-punctuation';
}) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={label}
        {...inputProps}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  fieldLabel: {
    ...typography.smallMedium,
    color: colors.textSecondary,
  },
  input: {
    ...typography.body,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    backgroundColor: colors.surface,
  },
  explainCard: {
    gap: spacing.xs,
    backgroundColor: colors.infoBg,
    borderColor: colors.infoBorder,
  },
  explainTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  explainText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  textCard: {
    gap: spacing.sm,
  },
  mandateText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  code: {
    ...typography.small,
    color: colors.textTertiary,
  },
  statusCard: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    backgroundColor: colors.successBg,
    borderColor: colors.successBorder,
  },
  statusTitle: {
    ...typography.bodyMedium,
    color: colors.success,
  },
  statusText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  consentRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  consentText: {
    ...typography.body,
    color: colors.textPrimary,
    flex: 1,
  },
  error: {
    ...typography.small,
    color: colors.danger,
  },
  footnote: {
    ...typography.small,
    color: colors.textTertiary,
  },
});
