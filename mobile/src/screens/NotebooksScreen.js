import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../AuthContext';
import { useTheme } from '../theme';
import { createNotebook, deleteNotebook, getNotebooks } from '../api';
import ServerUrlModal from '../components/ServerUrlModal';
import GroupsTab from './GroupsTab';
import BattleTab from './BattleTab';

export default function NotebooksScreen({ onSelectNotebook }) {
  const { user, logout } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();

  const [mainTab, setMainTab] = useState('notebooks'); // 'notebooks' | 'groups' | 'battle'
  const [notebooks, setNotebooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [serverModalVisible, setServerModalVisible] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await getNotebooks();
      setNotebooks(Array.isArray(data) ? data : []);
    } catch (err) {
      Alert.alert('Lỗi tải danh sách', err.message || 'Không thể tải notebooks');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const nb = await createNotebook(newTitle.trim());
      setNotebooks((prev) => [nb, ...prev]);
      setNewTitle('');
      setIsCreating(false);
      onSelectNotebook(nb);
    } catch (err) {
      Alert.alert('Lỗi', err.message || 'Không thể tạo notebook');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = (nb) => {
    Alert.alert('Xóa Notebook', `Bạn có chắc muốn xóa "${nb.title}" và toàn bộ tài liệu bên trong?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteNotebook(nb.id);
            setNotebooks((prev) => prev.filter((item) => item.id !== nb.id));
          } catch (err) {
            Alert.alert('Lỗi', err.message || 'Không thể xóa notebook');
          }
        },
      },
    ]);
  };

  const formatDate = (iso) => {
    try {
      return new Date(iso).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={styles.headerBrand}>
          <View style={[styles.logoMini, { backgroundColor: colors.primary }]}>
            <Ionicons name="sparkles" size={18} color="#ffffff" />
          </View>
          <View>
            <Text style={[styles.headerTitle, { color: colors.text }]}>DocuGraph RAG</Text>
            <Text style={[styles.headerSub, { color: colors.textSecondary }]} numberOfLines={1}>
              {user?.full_name || user?.email}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setServerModalVisible(true)}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
          >
            <Ionicons name="server-outline" size={17} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={toggleTheme}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
          >
            <Ionicons name={isDark ? 'sunny' : 'moon'} size={17} color={isDark ? '#fbbf24' : colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() =>
              Alert.alert('Đăng xuất', 'Bạn muốn đăng xuất khỏi tài khoản này?', [
                { text: 'Hủy', style: 'cancel' },
                { text: 'Đăng xuất', style: 'destructive', onPress: logout },
              ])
            }
            style={[styles.iconBtn, { backgroundColor: colors.dangerSoft, borderColor: colors.border }]}
          >
            <Ionicons name="log-out-outline" size={17} color={colors.danger} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Top 3-Tab Switcher: Notebooks | Nhóm học | Đấu trí */}
      <View style={[styles.mainTabRow, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {[
          { key: 'notebooks', label: 'Notebooks', icon: 'book-outline' },
          { key: 'groups', label: 'Nhóm học', icon: 'people-outline' },
          { key: 'battle', label: 'Đấu trí', icon: 'trophy-outline' },
        ].map((t) => {
          const active = mainTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setMainTab(t.key)}
              style={[
                styles.mainTabBtn,
                active && { backgroundColor: colors.primarySoft, borderColor: colors.primary },
              ]}
            >
              <Ionicons name={t.icon} size={15} color={active ? colors.primary : colors.textSecondary} />
              <Text style={{ color: active ? colors.primary : colors.textSecondary, fontSize: 12, fontWeight: '700' }}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {mainTab === 'groups' ? (
        <GroupsTab myNotebooks={notebooks} onOpenSharedNotebook={onSelectNotebook} />
      ) : mainTab === 'battle' ? (
        <BattleTab myNotebooks={notebooks} />
      ) : (
        <>
      {/* Action Bar */}
      <View style={styles.actionWrap}>
        {isCreating ? (
          <View style={[styles.createBox, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}>
            <TextInput
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="Nhập tên notebook mới..."
              placeholderTextColor={colors.textMuted}
              style={[styles.createInput, { color: colors.text }]}
              autoFocus
            />
            <TouchableOpacity
              onPress={handleCreate}
              disabled={creating || !newTitle.trim()}
              style={[styles.createSubmit, { backgroundColor: colors.primary, opacity: newTitle.trim() ? 1 : 0.5 }]}
            >
              {creating ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.createSubmitText}>Tạo</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setIsCreating(false);
                setNewTitle('');
              }}
              style={{ padding: 8 }}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.sectionHeader}>
            <View>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Notebooks của bạn</Text>
              <Text style={[styles.sectionSub, { color: colors.textSecondary }]}>
                Kéo xuống để đồng bộ dữ liệu mới nhất
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setIsCreating(true)}
              style={[styles.newBtn, { backgroundColor: colors.primary }]}
            >
              <Ionicons name="add" size={18} color="#ffffff" />
              <Text style={styles.newBtnText}>Tạo mới</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={notebooks}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadData(true)}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="book-outline" size={44} color={colors.primary} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>Chưa có notebook nào</Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                Tạo notebook đầu tiên để chụp ảnh OCR, tải PDF hoặc hỏi đáp cùng AI.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => onSelectNotebook(item)}
              activeOpacity={0.8}
              style={[styles.nbCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={styles.nbTop}>
                <View style={[styles.nbIcon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name="book" size={20} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.nbTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.nbDesc, { color: colors.textMuted }]} numberOfLines={1}>
                    {item.description || 'Chạm để mở tài liệu, chat AI & đồ thị'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => handleDelete(item)} style={styles.delBtn}>
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </TouchableOpacity>
              </View>

              <View style={[styles.nbFooter, { borderTopColor: colors.border }]}>
                <View style={[styles.countPill, { backgroundColor: colors.surfaceAlt }]}>
                  <Ionicons name="document-text-outline" size={13} color={colors.primary} />
                  <Text style={[styles.countText, { color: colors.textSecondary }]}>
                    {item.source_count || 0} tài liệu
                  </Text>
                </View>
                <Text style={[styles.dateText, { color: colors.textMuted }]}>
                  {formatDate(item.created_at)}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
        </>
      )}

      <ServerUrlModal visible={serverModalVisible} onClose={() => setServerModalVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerBrand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  logoMini: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  headerSub: { fontSize: 12, maxWidth: 160 },
  headerActions: { flexDirection: 'row', gap: 8 },
  mainTabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  mainTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionWrap: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  sectionSub: { fontSize: 12, marginTop: 2 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  newBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  createBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  createInput: { flex: 1, fontSize: 14, paddingVertical: 6 },
  createSubmit: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  createSubmitText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, gap: 12, paddingBottom: 32 },
  emptyCard: {
    alignItems: 'center',
    padding: 32,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 20,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 12 },
  emptySub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  nbCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
  },
  nbTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nbIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nbTitle: { fontSize: 16, fontWeight: '700' },
  nbDesc: { fontSize: 12, marginTop: 2 },
  delBtn: { padding: 6 },
  nbFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countText: { fontSize: 12, fontWeight: '600' },
  dateText: { fontSize: 12 },
});
