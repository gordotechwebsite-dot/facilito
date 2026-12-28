import { Alert, type AlertButton } from 'react-native';

// react-native-web no implementa Alert.alert; lo emulamos con diálogos del navegador.
Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
  const text = [title, message].filter(Boolean).join('\n\n');
  const options = buttons ?? [];
  if (options.length <= 1) {
    window.alert(text);
    options[0]?.onPress?.();
    return;
  }
  const cancel = options.find((b) => b.style === 'cancel');
  const actions = options.filter((b) => b !== cancel);
  if (actions.length === 1 && cancel) {
    (window.confirm(text) ? actions[0] : cancel).onPress?.();
    return;
  }
  const list = actions.map((b, i) => `${i + 1}. ${b.text ?? ''}`).join('\n');
  const choice = Number(window.prompt(`${text}\n\n${list}`));
  (actions[choice - 1] ?? cancel)?.onPress?.();
};
