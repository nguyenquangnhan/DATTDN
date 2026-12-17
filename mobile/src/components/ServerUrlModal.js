import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { checkServerHealth, getApiUrl, setApiUrl } from '../api';

export default function ServerUrlModal({ visible, onClose }) {
  const { colors } = useTheme();
  const [url, setUrl] = useState('');
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null); // { ok: boolean, text: string }

  useEffect(() => {
    if (visible) {
      setStatusMsg(null);
      getApiUrl().then(setUrl);
    }
  }, [visible]);

  const handleTestAndSave = async () => {
    const clean = url.trim().replace(/\/+$/, '');
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      setStatusMsg({ ok: false, text: 'URL phải bắt đầu bằng http:// hoặc https://' });
      return;
    }

    setTesting(true);
    setStatusMsg(null);
    try {
      await checkServerHealth(clean);
      await setApiUrl(clean);
      setStatusMsg({ ok: true, text: 'Kết nối thành công và đã lưu địa chỉ Backend!' });
    } catch (err) {
      await setApiUrl(clean);
      setStatusMsg({
        ok: false,
        text: `Đã lưu URL nhưng chưa kết nối được (${err.message}). Hãy kiểm tra server hoặc Tunnel.`,
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Ionicons name="server-outline" size={20} color={colors.primary} />
              <Text style={[styles.title, { color: colors.text }]}>Cấu hình Backend URL</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Nhập địa chỉ HTTPS của Cloudflare Tunnel (ví dụ: https://xxx.trycloudflare.com) hoặc IP LAN máy tính (ví dụ: http://192.168.1.10:8000).
          </Text>

          <TextInput
            value={url}
            onChangeText={setUrl}
            placeholder="https://xxx.trycloudflare.com"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.borderStrong,
                color: colors.text,
              },
            ]}
          />

          {statusMsg && (
            <View
              style={[
                styles.statusBox,
                {
                  backgroundColor: statusMsg.ok ? colors.successSoft : colors.dangerSoft,
                  borderColor: statusMsg.ok ? colors.success : colors.danger,
                },
              ]}
            >
              <Ionicons
                name={statusMsg.ok ? 'checkmark-circle' : 'alert-circle'}
                size={16}
                color={statusMsg.ok ? colors.success : colors.danger}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: statusMsg.ok ? colors.success : colors.danger },
                ]}
              >
                {statusMsg.text}
              </Text>
            </View>
          )}

          <View style={styles.actions}>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.btnSecondary, { borderColor: colors.borderStrong }]}
            >
              <Text style={[styles.btnSecondaryText, { color: colors.textSecondary }]}>Đóng</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleTestAndSave}
              disabled={testing}
              style={[styles.btnPrimary, { backgroundColor: colors.primary }]}
            >
              {testing ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.btnPrimaryText}>Kiểm tra &amp; Lưu</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  hint: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 12,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  statusText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'flex-end',
  },
  btnSecondary: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  btnSecondaryText: {
    fontSize: 14,
    fontWeight: '600',
  },
  btnPrimary: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    minWidth: 130,
    alignItems: 'center',
  },
  btnPrimaryText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
