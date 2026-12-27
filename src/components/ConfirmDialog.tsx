import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from './Button';
import { radius, readingFont, spacing, useThemed, type Palette } from './theme';

interface Props {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Styles the confirm button as a destructive action. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A confirmation dialog in the app's own style, instead of the system alert. */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
  onConfirm,
  onCancel,
}: Props) {
  const { styles } = useThemed(makeStyles);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Pressable style={styles.backdrop} onPress={onCancel}>
        {/* Swallow presses on the card so only the backdrop dismisses. */}
        <Pressable style={styles.card} onPress={() => {}}>
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.buttons}>
            <Button kind="secondary" label={cancelLabel} style={styles.button} onPress={onCancel} />
            <Button
              kind={destructive ? 'danger' : 'primary'}
              label={confirmLabel}
              style={styles.button}
              onPress={onConfirm}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.backdrop,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    card: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: spacing.lg,
    },
    title: { fontFamily: readingFont, fontSize: 20, color: colors.text },
    message: { marginTop: spacing.sm, fontSize: 15, lineHeight: 22, color: colors.muted },
    button: { flex: 1 },
    buttons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  });
