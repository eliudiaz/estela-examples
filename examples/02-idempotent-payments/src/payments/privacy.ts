import { Pack, Show, type PrivacyModuleOptions, type SealKeyProvider } from '@estela/nest';

const sealKey = {
  id: 'pay1',
  key: Uint8Array.from({ length: 32 }, (_, index) => index + 3),
};

export const paymentSealKeys: SealKeyProvider = {
  async current() {
    return sealKey;
  },
  async byId(id: string) {
    return id === sealKey.id ? sealKey : undefined;
  },
};

export const paymentPrivacy: PrivacyModuleOptions = {
  packs: [Pack.SecretsV1, Pack.PersonalV1],
  sealKeys: paymentSealKeys,
  profiles: {
    card: {
      fields: [
        { path: '**.pan', name: 'card.pan', show: Show.Ends, showLast: 4 },
        { path: '**.cvv', name: 'card.cvv', show: Show.Omitted },
        { path: '**.email', name: 'payer.email', show: Show.Hidden },
        { path: '**.cardholder', name: 'payer.name', show: Show.Hidden },
      ],
    },
  },
};
