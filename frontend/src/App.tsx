import { useEffect, useState, useCallback } from 'react'
import type { ChangeEvent } from 'react'
import './App.css'
import stampGood from './assets/インターン　スタンプ　よかった.png'
import stampNormal from './assets/インターン　いいねスタンプ　通常通り.png'
import stampConcern from './assets/インターン　いいねスタンプ　大丈夫？.png'
import EntryModal from './components/EntryModal'
import StudentView from './views/StudentView'
import TeacherView from './views/TeacherView'
import AdminView from './views/AdminView'

type Me = {
  id: number
  username: string
  role: 'student' | 'teacher' | 'admin'
  grade?: number | null
  class_number?: number | null
}

// 開発では同一オリジン固定（環境変数の影響を避ける）
const API_BASE = ''

function App() {
  const [me, setMe] = useState<Me | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [entries, setEntries] = useState<Array<{ id: number; entry_date: string; submit_date: string; is_read: boolean }>>([])
  // demo view switcher (表示ロールを手動切替)
  const [viewAsRole, setViewAsRole] = useState<Me['role'] | ''>('')
  const [authDisabled, setAuthDisabled] = useState(false)
  // teacher
  const [tStatus, setTStatus] = useState<null | { date: string; total_students: number; submitted: number; not_submitted: number; students: Array<{ id: number; username: string; submitted: boolean; is_read: boolean }> }>(null)
  const [tDate, setTDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [tEntries, setTEntries] = useState<Array<{ id: number; user_id: number; entry_date: string; is_read: boolean }>>([])
  const [tWeekly, setTWeekly] = useState<Array<{ date: string; submitted: number }>>([])
  const [stampSelections, setStampSelections] = useState<Record<number, number>>({})
  const [viewEntry, setViewEntry] = useState<null | {
    id: number
    username?: string
    entry_date?: string
    submit_date?: string
    health_status?: string | null
    mental_status?: string | null
    reflection?: string | null
    stamp_type?: number | null
    comments?: Array<{ comment: string; created_at: string; teacher_name?: string | null }>
  }>(null)
  const [commentDraft, setCommentDraft] = useState('')
  const [commentMsg, setCommentMsg] = useState<string | null>(null)
  // admin
  const [users, setUsers] = useState<Array<{ id: number; username: string; role: string; grade?: number | null; class_number?: number | null }>>([])
  const [newUser, setNewUser] = useState<{ username: string; password: string; role: 'student'|'teacher'|'admin'; grade: string; class_number: string }>({ username: '', password: '', role: 'student', grade: '', class_number: '' })
  const [adminRoleFilter, setAdminRoleFilter] = useState<'all'|'student'|'teacher'|'admin'>('all')
  const [adminGradeFilter, setAdminGradeFilter] = useState<string>('')
  const [adminClassFilter, setAdminClassFilter] = useState<string>('')

  // 表示ロール（デモ切替を優先）。me が null のときは undefined になる
  const effectiveRole: '' | 'student' | 'teacher' | 'admin' | undefined = (viewAsRole || me?.role)

  const roleLabel = (r: '' | 'student' | 'teacher' | 'admin' | undefined) => (
    r === 'student' ? '生徒' :
    r === 'teacher' ? '担任' :
    r === 'admin' ? '管理者' :
    r === '' ? '自動' : ''
  )
  const todayStr = new Date().toISOString().slice(0, 10)
  const stampImages: Record<number, string> = { 1: stampGood, 2: stampNormal, 3: stampConcern }

  const openEntry = (ve: {
    id: number
    username?: string
    entry_date?: string
    submit_date?: string
    health_status?: string | null
    mental_status?: string | null
    reflection?: string | null
    stamp_type?: number | null
    comments?: Array<{ comment: string; created_at: string; teacher_name?: string | null }>
  }) => {
    setViewEntry(ve)
    setCommentDraft('')
    setCommentMsg(null)
  }

  const handleSendComment = async () => {
    setCommentMsg(null)
    if (!viewEntry?.id) return
    try {
      const res = await fetch(`${API_BASE}/api/teacher/entries/${viewEntry.id}/comment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ comment: commentDraft })
      })
      if (res.ok) {
        setCommentDraft('')
        setViewEntry(null)
      } else if (res.status === 404) {
        setCommentMsg('コメントAPIは未対応です（サーバ実装が必要）')
      } else if (res.status === 401 || res.status === 403) {
        setCommentMsg('権限がありません（ログイン/権限を確認）')
      } else {
        setCommentMsg('送信に失敗しました')
      }
    } catch {
      setCommentMsg('送信に失敗しました')
    }
  }

  useEffect(() => {
    void fetch(`${API_BASE}/api/auth/me`, { credentials: 'include' })
      .then(async (r) => (r.ok ? r.json() : null))
      .then(setMe)
      .catch(() => undefined)
    void fetch(`${API_BASE}/api/auth/config`)
      .then(async (r) => (r.ok ? r.json() : { auth_disabled: false }))
      .then((c) => setAuthDisabled(!!c.auth_disabled))
      .catch(() => setAuthDisabled(false))
  }, [])

  const refreshTeacherData = useCallback(async () => {
    const url = tDate ? `${API_BASE}/api/teacher/submission-status/${tDate}` : `${API_BASE}/api/teacher/submission-status`
    try {
      const [sRes, eRes, wRes] = await Promise.all([
        fetch(url, { credentials: 'include' }),
        fetch(`${API_BASE}/api/teacher/entries?date=${tDate}`, { credentials: 'include' }),
        fetch(`${API_BASE}/api/teacher/stats/weekly`, { credentials: 'include' }),
      ])
      setTStatus(sRes.ok ? await sRes.json() : null)
      setTEntries(eRes.ok ? await eRes.json() : [])
      setTWeekly(wRes.ok ? await wRes.json() : [])
    } catch {
      setTStatus(null); setTEntries([]); setTWeekly([])
    }
  }, [tDate])

  useEffect(() => {
    if (effectiveRole === 'student') {
      void fetch(`${API_BASE}/api/entries`, { credentials: 'include' })
        .then(async (r) => (r.ok ? r.json() : []))
        .then(setEntries)
        .catch(() => setEntries([]))
    }
    if (effectiveRole === 'teacher') {
      void refreshTeacherData()
    }
    if (effectiveRole === 'admin') {
      const shouldLoad = adminRoleFilter !== 'all' || !!adminGradeFilter || !!adminClassFilter
      if (!shouldLoad) {
        setUsers([])
      } else {
        void fetch(`${API_BASE}/api/admin/users`, { credentials: 'include' })
          .then(async (r) => (r.ok ? r.json() : []))
          .then(setUsers)
          .catch(() => setUsers([]))
      }
    }
  }, [effectiveRole, tDate, adminRoleFilter, adminGradeFilter, adminClassFilter, refreshTeacherData])

  const login = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password })
      })
      if (!res.ok) throw new Error('ログイン失敗')
      const data: Me = await res.json()
      setMe(data)
      // ログイン後に一覧取得
      const listRes = await fetch(`${API_BASE}/api/entries`, { credentials: 'include' })
      if (listRes.ok) setEntries(await listRes.json())
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'エラー')
    } finally {
      setLoading(false)
    }
  }

  const logout = async () => {
    await fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', credentials: 'include' })
    setMe(null)
    setEntries([])
  }

  if (!me) {
    return (
      <div style={{ maxWidth: 360, margin: '48px auto' }}>
        <h2>ログイン</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input placeholder="username" value={username} onChange={(e) => setUsername(e.target.value)} />
          <input placeholder="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button onClick={login} disabled={loading}>{loading ? '送信中...' : 'ログイン'}</button>
          {error && <div style={{ color: 'red' }}>{error}</div>}
        </div>
        <hr style={{ margin: '24px 0' }} />
        <h3>新規登録</h3>
        <SignupAll />
      </div>
    )
  }

  return (
    <div className="app-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>ようこそ, {me.username}（{roleLabel(effectiveRole)}）</h3>
        <button onClick={logout}>ログアウト</button>
      </div>

      {authDisabled && (
        <div style={{ margin: '8px 0' }}>
          <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
            表示ロール
            <select
              value={viewAsRole}
              onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                setViewAsRole(e.target.value as '' | 'student' | 'teacher' | 'admin')
              }
            >
              <option value=''>自動</option>
              <option value='student'>生徒</option>
              <option value='teacher'>担任</option>
              <option value='admin'>管理者</option>
            </select>
          </label>
        </div>
      )}

      {effectiveRole === 'student' && (
        <StudentView
          meUsername={me.username}
          entries={entries}
          setEntries={setEntries}
          openEntry={openEntry}
        />
      )}
      {viewEntry && (
        <EntryModal
          viewEntry={viewEntry}
          isTeacher={effectiveRole === 'teacher'}
          stampImages={stampImages}
          commentDraft={commentDraft}
          onChangeCommentDraft={setCommentDraft}
          onClose={() => setViewEntry(null)}
          onSend={handleSendComment}
          commentMsg={commentMsg}
        />
      )}
      {effectiveRole === 'teacher' && (
        <TeacherView
          tStatus={tStatus}
          tDate={tDate}
          setTDate={setTDate}
          tEntries={tEntries}
          setTEntries={setTEntries}
          tWeekly={tWeekly}
          stampImages={stampImages}
          stampSelections={stampSelections}
          setStampSelections={setStampSelections}
          todayStr={todayStr}
          refreshStatus={refreshTeacherData}
          authDisabled={authDisabled}
          openEntry={openEntry}
        />
      )}
      {effectiveRole === 'admin' && (
        <AdminView
          users={users}
          setUsers={setUsers}
          newUser={newUser}
          setNewUser={setNewUser}
          adminRoleFilter={adminRoleFilter}
          setAdminRoleFilter={setAdminRoleFilter}
          adminGradeFilter={adminGradeFilter}
          setAdminGradeFilter={setAdminGradeFilter}
          adminClassFilter={adminClassFilter}
          setAdminClassFilter={setAdminClassFilter}
        />
      )}
    </div>
  )
}

export default App

function SignupAll() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'student'|'teacher'|'admin'>('student')
  const [grade, setGrade] = useState('')
  const [classNumber, setClassNumber] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  const submit = async () => {
    setMsg(null)
    const path = role === 'student' ? 'signup' : role === 'teacher' ? 'signup_teacher' : 'signup_admin'
    const payload =
      role === 'student'
        ? { username, password, grade: grade ? Number(grade) : null, class_number: classNumber ? Number(classNumber) : null }
        : role === 'teacher'
        ? { username, password, grade: Number(grade), class_number: Number(classNumber) }
        : { username, password }
    const res = await fetch(`${API_BASE}/api/auth/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(payload)
    })
    if (res.status === 201) {
      setMsg('登録しました。ログインしてください。')
      setUsername(''); setPassword(''); setGrade(''); setClassNumber('')
    } else if (res.status === 409) {
      setMsg('そのユーザー名は既に存在します')
    } else {
      setMsg('登録に失敗しました')
    }
  }

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <select value={role} onChange={(e) => setRole(e.target.value as 'student'|'teacher'|'admin')}>
        <option value="student">student</option>
        <option value="teacher">teacher</option>
        <option value="admin">admin</option>
      </select>
      <input placeholder="username" value={username} onChange={(e) => setUsername(e.target.value)} />
      <input placeholder="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {(role === 'student' || role === 'teacher') && <input placeholder="grade" value={grade} onChange={(e) => setGrade(e.target.value)} />}
      {(role === 'student' || role === 'teacher') && <input placeholder="class_number" value={classNumber} onChange={(e) => setClassNumber(e.target.value)} />}
      <button onClick={submit}>登録</button>
      {msg && <div>{msg}</div>}
    </div>
  )
}
