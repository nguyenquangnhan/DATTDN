import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import {
  createStudyGroup,
  getStudyGroupDetail,
  getStudyGroups,
  joinStudyGroup,
  shareNotebookToGroup,
} from '../api';

export default function GroupsTab({ myNotebooks = [], onOpenSharedNotebook }) {
  const { colors } = useTheme();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [groupName, setGroupName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getStudyGroups();
      setGroups(Array.isArray(data) ? data : []);
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const openGroup = async (g) => {
    setSelectedGroup(g);
    setBusy(true);
    try {
      const d = await getStudyGroupDetail(g.id);
      setDetail(d);
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!groupName.trim()) return;
    setBusy(true);
    try {
      const g = await createStudyGroup(groupName.trim());
      setGroupName('');
      await loadGroups();
      openGroup(g);
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) return;
    setBusy(true);
    try {
      const res = await joinStudyGroup(joinCode.trim());
      Alert.alert('Thành công', res.message || 'Đã tham gia nhóm!');
      setJoinCode('');
      await loadGroups();
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleShareNotebook = async (nbId) => {
    if (!selectedGroup) return;
    try {
      const res = await shareNotebookToGroup(selectedGroup.id, nbId);
      Alert.alert('Đã chia sẻ', res.message || 'Chia sẻ Zero-Token thành công!');
      openGroup(selectedGroup);
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    }
  };

  if (selectedGroup) {
    return (
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.rowBetween}>
          <TouchableOpacity
            onPress={() => {
              setSelectedGroup(null);
              setDetail(null);
            }}
            style={[styles.pillBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="arrow-back" size={16} color={colors.text} />
            <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>Quay lại</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={async () => {
              await Clipboard.setStringAsync(selectedGroup.invite_code);
              Alert.alert('Đã chép mã mời', selectedGroup.invite_code);
            }}
            style={[styles.pillBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
          >
            <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 13 }}>
              Mã: {selectedGroup.invite_code}
            </Text>
            <Ionicons name="copy-outline" size={14} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <Text style={[styles.heading, { color: colors.text }]}>{selectedGroup.name}</Text>

        {busy || !detail ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 24 }} />
        ) : (
          <>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Chia sẻ Notebook của bạn (Zero-Token)
              </Text>
              {myNotebooks.length === 0 ? (
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Bạn chưa có notebook nào.</Text>
              ) : (
                myNotebooks.map((nb) => (
                  <TouchableOpacity
                    key={nb.id}
                    onPress={() => handleShareNotebook(nb.id)}
                    style={[styles.shareRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                  >
                    <Text style={{ color: colors.text, fontSize: 13, flex: 1 }} numberOfLines={1}>
                      {nb.title}
                    </Text>
                    <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Chia sẻ</Text>
                  </TouchableOpacity>
                ))
              )}
            </View>

            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Kho tài liệu chung ({detail.shared_notebooks.length})
              </Text>
              {detail.shared_notebooks.length === 0 ? (
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>Chưa có notebook nào được chia sẻ.</Text>
              ) : (
                detail.shared_notebooks.map((nb) => (
                  <TouchableOpacity
                    key={nb.notebook_id}
                    onPress={() =>
                      onOpenSharedNotebook({ id: nb.notebook_id, title: nb.title, source_count: nb.source_count })
                    }
                    style={[styles.shareRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{nb.title}</Text>
                      <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                        Chia sẻ bởi {nb.shared_by} · {nb.source_count} tài liệu
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                  </TouchableOpacity>
                ))
              )}
            </View>

            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Thành viên ({detail.members.length})
              </Text>
              {detail.members.map((m) => (
                <Text key={m.user_id} style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 4 }}>
                  • {m.full_name} ({m.role === 'owner' ? 'Trưởng nhóm' : 'Thành viên'})
                </Text>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Tạo nhóm học tập</Text>
        <View style={styles.inputRow}>
          <TextInput
            value={groupName}
            onChangeText={setGroupName}
            placeholder="Tên nhóm (VD: Nhóm AI VKU)..."
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.borderStrong, color: colors.text }]}
          />
          <TouchableOpacity
            onPress={handleCreate}
            disabled={busy || !groupName.trim()}
            style={[styles.btn, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.btnText}>Tạo</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Vào nhóm bằng mã mời 6 ký tự</Text>
        <View style={styles.inputRow}>
          <TextInput
            value={joinCode}
            onChangeText={(t) => setJoinCode(t.toUpperCase())}
            placeholder="VD: DG7K2M"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="characters"
            style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.borderStrong, color: colors.text }]}
          />
          <TouchableOpacity
            onPress={handleJoin}
            disabled={busy || !joinCode.trim()}
            style={[styles.btn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.btnText}>Vào</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
      ) : (
        groups.map((g) => (
          <TouchableOpacity
            key={g.id}
            onPress={() => openGroup(g)}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={styles.rowBetween}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15, flex: 1 }}>{g.name}</Text>
              <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 13 }}>{g.invite_code}</Text>
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 6 }}>
              {g.member_count} thành viên · {g.shared_notebook_count} notebook chia sẻ
            </Text>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 14, gap: 12, paddingBottom: 32 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700' },
  heading: { fontSize: 18, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 42, fontSize: 14 },
  btn: { paddingHorizontal: 18, borderRadius: 12, justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
});
