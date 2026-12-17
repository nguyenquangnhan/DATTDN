import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { addSourceUrl, deleteSource, getSources, uploadSourceFile } from '../api';

export default function SourcesTab({ notebookId, onSourcesCountChange }) {
  const { colors } = useTheme();
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [previewSource, setPreviewSource] = useState(null);

  const loadSources = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await getSources(notebookId);
        const list = Array.isArray(data) ? data : [];
        setSources(list);
        onSourcesCountChange?.(list.length);
      } catch (err) {
        Alert.alert('Lỗi', err.message || 'Không thể tải danh sách tài liệu');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [notebookId, onSourcesCountChange]
  );

  useEffect(() => {
    loadSources();
  }, [loadSources]);

  // Auto-poll every 3s while any document is still processing
  useEffect(() => {
    const hasProcessing = sources.some((s) => s.status === 'processing');
    if (!hasProcessing) return;
    const timer = setInterval(async () => {
      try {
        const data = await getSources(notebookId);
        const list = Array.isArray(data) ? data : [];
        setSources(list);
        onSourcesCountChange?.(list.length);
      } catch {
        // ignore transient poll errors
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [sources, notebookId, onSourcesCountChange]);

  // Nén & chuẩn hóa ảnh (đổi .HEIC của iPhone sang .jpg, resize <= 1600px để OCR nhanh & nhẹ)
  const prepareAndUploadImage = async (asset) => {
    setUploading(true);
    try {
      const actions = [];
      if (asset.width && asset.width > 1600) {
        actions.push({ resize: { width: 1600 } });
      }
      const manipulated = await ImageManipulator.manipulateAsync(
        asset.uri,
        actions,
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
      );
      const filename = `scan_${Date.now()}.jpg`;
      await uploadSourceFile(notebookId, {
        uri: manipulated.uri,
        name: filename,
        type: 'image/jpeg',
      });
      await loadSources();
    } catch (err) {
      Alert.alert('Lỗi tải ảnh', err.message || 'Không thể tải ảnh lên server');
    } finally {
      setUploading(false);
    }
  };

  const handleCameraScan = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Thiếu quyền Camera', 'Vui lòng cấp quyền Camera để chụp tài liệu OCR.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    if (!result.canceled && result.assets?.[0]) {
      await prepareAndUploadImage(result.assets[0]);
    }
  };

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Thiếu quyền Thư viện ảnh', 'Vui lòng cấp quyền truy cập ảnh.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    if (!result.canceled && result.assets?.[0]) {
      await prepareAndUploadImage(result.assets[0]);
    }
  };

  const handlePickPdf = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setUploading(true);
      await uploadSourceFile(notebookId, {
        uri: asset.uri,
        name: asset.name || `document_${Date.now()}.pdf`,
        type: asset.mimeType || 'application/pdf',
      });
      await loadSources();
    } catch (err) {
      Alert.alert('Lỗi tải tài liệu', err.message || 'Không thể tải file lên server');
    } finally {
      setUploading(false);
    }
  };

  const handleAddUrl = async () => {
    const clean = urlInput.trim();
    if (!clean) return;
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      Alert.alert('URL chưa hợp lệ', 'Đường dẫn phải bắt đầu bằng http:// hoặc https://');
      return;
    }
    setUploading(true);
    try {
      await addSourceUrl(notebookId, clean);
      setUrlInput('');
      await loadSources();
    } catch (err) {
      Alert.alert('Lỗi thêm URL', err.message || 'Không thể xử lý đường dẫn này');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = (src) => {
    Alert.alert('Xóa tài liệu', `Xóa "${src.original_name}" khỏi notebook?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSource(notebookId, src.id);
            const next = sources.filter((s) => s.id !== src.id);
            setSources(next);
            onSourcesCountChange?.(next.length);
          } catch (err) {
            Alert.alert('Lỗi', err.message || 'Không thể xóa tài liệu');
          }
        },
      },
    ]);
  };

  const renderStatus = (status) => {
    if (status === 'ready') {
      return (
        <View style={[styles.badge, { backgroundColor: colors.successSoft }]}>
          <Ionicons name="checkmark-circle" size={12} color={colors.success} />
          <Text style={[styles.badgeText, { color: colors.success }]}>Sẵn sàng</Text>
        </View>
      );
    }
    if (status === 'processing') {
      return (
        <View style={[styles.badge, { backgroundColor: colors.warningSoft }]}>
          <ActivityIndicator size={10} color={colors.warning} />
          <Text style={[styles.badgeText, { color: colors.warning }]}>Đang xử lý</Text>
        </View>
      );
    }
    return (
      <View style={[styles.badge, { backgroundColor: colors.dangerSoft }]}>
        <Ionicons name="close-circle" size={12} color={colors.danger} />
        <Text style={[styles.badgeText, { color: colors.danger }]}>Lỗi</Text>
      </View>
    );
  };

  const getIconName = (type) => {
    if (type === 'url') return 'globe-outline';
    if (type === 'image') return 'image-outline';
    return 'document-text-outline';
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Upload Action Panel */}
      <View style={[styles.uploadCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Thêm tài liệu nguồn</Text>

        <View style={styles.btnGrid}>
          <TouchableOpacity
            onPress={handleCameraScan}
            disabled={uploading}
            style={[styles.actionBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <Ionicons name="camera" size={20} color={colors.primary} />
            <Text style={[styles.actionBtnText, { color: colors.primary }]}>Chụp OCR</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handlePickPdf}
            disabled={uploading}
            style={[styles.actionBtn, { backgroundColor: colors.accentSoft, borderColor: colors.accent }]}
          >
            <Ionicons name="document-attach" size={20} color={colors.accent} />
            <Text style={[styles.actionBtnText, { color: colors.accent }]}>PDF / DOCX</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handlePickImage}
            disabled={uploading}
            style={[styles.actionBtn, { backgroundColor: colors.successSoft, borderColor: colors.success }]}
          >
            <Ionicons name="images" size={20} color={colors.success} />
            <Text style={[styles.actionBtnText, { color: colors.success }]}>Thư viện</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.urlRow}>
          <TextInput
            value={urlInput}
            onChangeText={setUrlInput}
            placeholder="Dán đường dẫn bài viết (https://...)"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            keyboardType="url"
            style={[
              styles.urlInput,
              { backgroundColor: colors.inputBg, borderColor: colors.borderStrong, color: colors.text },
            ]}
          />
          <TouchableOpacity
            onPress={handleAddUrl}
            disabled={uploading || !urlInput.trim()}
            style={[
              styles.urlBtn,
              { backgroundColor: colors.primary, opacity: uploading || !urlInput.trim() ? 0.5 : 1 },
            ]}
          >
            <Ionicons name="link" size={18} color="#ffffff" />
          </TouchableOpacity>
        </View>

        {uploading && (
          <View style={styles.uploadingRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[styles.uploadingText, { color: colors.textSecondary }]}>
              Đang nén &amp; tải tài liệu lên server...
            </Text>
          </View>
        )}
      </View>

      {/* Sources List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={sources}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadSources(true)}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="folder-open-outline" size={38} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Chưa có tài liệu nào. Hãy chụp ảnh OCR hoặc chọn PDF ở trên!
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => setPreviewSource(item)}
              style={[styles.sourceItem, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={[styles.sourceIcon, { backgroundColor: colors.surfaceAlt }]}>
                <Ionicons name={getIconName(item.file_type)} size={19} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sourceName, { color: colors.text }]} numberOfLines={1}>
                  {item.original_name}
                </Text>
                <View style={styles.metaRow}>
                  {renderStatus(item.status)}
                  {item.page_count ? (
                    <Text style={[styles.pageTag, { color: colors.primary }]}>
                      {item.page_count} trang
                    </Text>
                  ) : null}
                  <Text style={[styles.typeTag, { color: colors.textMuted }]}>
                    {(item.file_type || '').toUpperCase()}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => handleDelete(item)} style={{ padding: 6 }}>
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </TouchableOpacity>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Content Preview Modal */}
      <Modal
        visible={Boolean(previewSource)}
        transparent
        animationType="slide"
        onRequestClose={() => setPreviewSource(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]} numberOfLines={1}>
                {previewSource?.original_name}
              </Text>
              <TouchableOpacity onPress={() => setPreviewSource(null)} style={{ padding: 4 }}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody}>
              <Text style={[styles.modalText, { color: colors.textSecondary }]}>
                {previewSource?.content_preview ||
                  previewSource?.error_message ||
                  'Chưa có nội dung văn bản trích xuất.'}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  uploadCard: {
    margin: 14,
    marginBottom: 8,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', marginBottom: 12 },
  btnGrid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  actionBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  actionBtnText: { fontSize: 12, fontWeight: '700' },
  urlRow: { flexDirection: 'row', gap: 8 },
  urlInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13,
  },
  urlBtn: {
    width: 44,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  uploadingText: { fontSize: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, paddingTop: 6, gap: 10, paddingBottom: 24 },
  emptyBox: {
    alignItems: 'center',
    padding: 28,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  sourceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  sourceIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceName: { fontSize: 14, fontWeight: '600', marginBottom: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeText: { fontSize: 11, fontWeight: '600' },
  pageTag: { fontSize: 11, fontWeight: '700' },
  typeTag: { fontSize: 11, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    gap: 10,
  },
  modalTitle: { flex: 1, fontSize: 15, fontWeight: '700' },
  modalBody: { padding: 16 },
  modalText: { fontSize: 14, lineHeight: 22, paddingBottom: 28 },
});
