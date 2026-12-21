import { Dialog } from '@components';
import { useTranslationSettings } from '@hooks/persisted/useTranslationSettings';
import { getString } from '@i18n/translations';
import { getLanguageName } from '@services/translate/languages';

interface TranslateChaptersDialogProps {
  visible: boolean;
  count: number;
  onDismiss: () => void;
  onTranslate: () => void;
  onRestore: () => void;
  onOpenSettings: () => void;
}

const providerLabels = {
  google: 'translate.providerGoogle',
  microsoft: 'translate.providerMicrosoft',
  yandex: 'translate.providerYandex',
  ai: 'translate.providerAi',
} as const;

const TranslateChaptersDialog = ({
  visible,
  count,
  onDismiss,
  onTranslate,
  onRestore,
  onOpenSettings,
}: TranslateChaptersDialogProps) => {
  const { provider, targetLang } = useTranslationSettings();

  return (
    <Dialog.Root visible={visible} onDismiss={onDismiss}>
      <Dialog.Header>
        <Dialog.Title>{getString('translate.chaptersTitle')}</Dialog.Title>
        <Dialog.Description>
          {getString('translate.chaptersMessage', {
            count,
            provider: getString(providerLabels[provider]),
            language: getLanguageName(targetLang),
          })}
        </Dialog.Description>
      </Dialog.Header>
      <Dialog.Actions>
        <Dialog.Action onPress={onOpenSettings}>
          {getString('translate.settings')}
        </Dialog.Action>
        <Dialog.Action onPress={onRestore}>
          {getString('translate.restoreOriginal')}
        </Dialog.Action>
        <Dialog.Action onPress={onTranslate}>
          {getString('translate.translate')}
        </Dialog.Action>
      </Dialog.Actions>
    </Dialog.Root>
  );
};

export default TranslateChaptersDialog;
