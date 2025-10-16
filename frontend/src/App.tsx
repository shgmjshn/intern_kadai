import { useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import './App.css'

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
  const [entryDate, setEntryDate] = useState('')
  const [health, setHealth] = useState('')
  const [mental, setMental] = useState('')
  const [reflection, setReflection] = useState('')
  // demo view switcher (表示ロールを手動切替)
  const [viewAsRole, setViewAsRole] = useState<Me['role'] | ''>('')
  // teacher
  const [tStatus, setTStatus] = useState<null | { date: string; total_students: number; submitted: number; not_submitted: number; students: Array<{ id: number; username: string; submitted: boolean; is_read: boolean }> }>(null)
  const [tEntries, setTEntries] = useState<Array<{ id: number; user_id: number; entry_date: string; is_read: boolean }>>([])
  const [tWeekly, setTWeekly] = useState<Array<{ date: string; submitted: number }>>([])
  // admin
  const [users, setUsers] = useState<Array<{ id: number; username: string; role: string; grade?: number | null; class_number?: number | null }>>([])
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'student', grade: '', class_number: '' })

  // 表示ロール（デモ切替を優先）。me が null のときは undefined になる
  const effectiveRole: '' | 'student' | 'teacher' | 'admin' | undefined = (viewAsRole || me?.role)

  const roleLabel = (r: '' | 'student' | 'teacher' | 'admin' | undefined) => (
    r === 'student' ? '生徒' :
    r === 'teacher' ? '担任' :
    r === 'admin' ? '管理者' :
    r === '' ? '自動' : ''
  )
  const todayStr = new Date().toISOString().slice(0, 10)

  useEffect(() => {
    void fetch(`${API_BASE}/api/auth/me`, { credentials: 'include' })
      .then(async (r) => (r.ok ? r.json() : null))
      .then(setMe)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (effectiveRole === 'student') {
      void fetch(`${API_BASE}/api/entries`, { credentials: 'include' })
        .then(async (r) => (r.ok ? r.json() : []))
        .then(setEntries)
        .catch(() => setEntries([]))
    }
    if (effectiveRole === 'teacher') {
      void fetch(`${API_BASE}/api/teacher/submission-status`, { credentials: 'include' })
        .then(async (r) => (r.ok ? r.json() : null))
        .then(setTStatus)
        .catch(() => setTStatus(null))
      void fetch(`${API_BASE}/api/teacher/entries`, { credentials: 'include' })
        .then(async (r) => (r.ok ? r.json() : []))
        .then(setTEntries)
        .catch(() => setTEntries([]))
      void fetch(`${API_BASE}/api/teacher/stats/weekly`, { credentials: 'include' })
        .then(async (r) => (r.ok ? r.json() : []))
        .then(setTWeekly)
        .catch(() => setTWeekly([]))
    }
    if (effectiveRole === 'admin') {
      void fetch(`${API_BASE}/api/admin/users`, { credentials: 'include' })
        .then(async (r) => (r.ok ? r.json() : []))
        .then(setUsers)
        .catch(() => setUsers([]))
    }
  }, [effectiveRole])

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
    <div style={{ maxWidth: 960, margin: '24px auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>ようこそ, {me.username}（{roleLabel(effectiveRole)}）</h3>
        <button onClick={logout}>ログアウト</button>
      </div>

      {/* デモ閲覧用ロール切替（表示のみ。API権限はサーバ側デモモードで対応）*/}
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

      {effectiveRole === 'student' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div>
            <h4 style={{ marginBottom: 10 }}>生徒: 今日の提出</h4>
            <div style={{ display: 'grid', gap: 8, maxWidth: 520 }}>
              <label style={{ display: 'grid', gridTemplateColumns: 'calc(7em - 30px) 1fr', alignItems: 'center', columnGap: 8 }}>
                <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>記録日：</span>
                <input value={entryDate} onChange={(e) => setEntryDate(e.target.value)} placeholder={todayStr} />
              </label>
              <label style={{ display: 'grid', gridTemplateColumns: 'calc(7em - 30px) 1fr', alignItems: 'center', columnGap: 8 }}>
                <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>体調：</span>
                <input value={health} onChange={(e) => setHealth(e.target.value)} placeholder="よかった/ふつう/わるい 等" />
              </label>
              <label style={{ display: 'grid', gridTemplateColumns: 'calc(7em - 30px) 1fr', alignItems: 'center', columnGap: 8 }}>
                <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>精神状態：</span>
                <input value={mental} onChange={(e) => setMental(e.target.value)} placeholder="元気/ふつう/落ち込み 等" />
              </label>
              <label style={{ display: 'grid', gridTemplateColumns: 'calc(7em - 30px) 1fr', alignItems: 'center', columnGap: 8 }}>
                <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>振り返り：</span>
                <textarea value={reflection} onChange={(e) => setReflection(e.target.value)} rows={4} placeholder="今日の○○の授業では、△△がわかった。" />
              </label>
              <button style={{ marginTop: 40 }} onClick={async () => {
                setLoading(true)
                setError(null)
                try {
                  const res = await fetch(`${API_BASE}/api/entries`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                      entry_date: entryDate,
                      health_status: health || null,
                      mental_status: mental || null,
                      reflection: reflection || null,
                    })
                  })
                  if (!res.ok) throw new Error('提出に失敗しました')
                  // フォームクリア
                  setHealth(''); setMental(''); setReflection('')
                  // 再取得
                  const listRes = await fetch(`${API_BASE}/api/entries`, { credentials: 'include' })
                  if (listRes.ok) setEntries(await listRes.json())
                } catch (e: unknown) {
                  setError(e instanceof Error ? e.message : 'エラー')
                } finally {
                  setLoading(false)
                }
              }} disabled={loading}>{loading ? '送信中...' : '提出'}</button>
              {error && <div style={{ color: 'red' }}>{error}</div>}
            </div>
          </div>
          <div>
            <h4 style={{ marginTop: 40}}>提出履歴</h4>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', textIndent: 'calc(3ch + 10px)', whiteSpace: 'nowrap' }}>対象日</th>
                  <th style={{ textAlign: 'left', textIndent: 'calc(3ch + 10px)', whiteSpace: 'nowrap' }}>提出日</th>
                  <th style={{ textAlign: 'left' }}>既読</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(e => (
                  <tr key={e.id}>
                    <td>{e.entry_date}</td>
                    <td>{e.submit_date}</td>
                    <td>{e.is_read ? '済' : '未'}</td>
                  </tr>
                ))}
                {entries.length === 0 && (
                  <tr><td colSpan={3}>提出履歴はまだありません</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {effectiveRole === 'teacher' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div>
            <h4 style={{ marginTop: 30, marginBottom: 10 }}>担任: 当日の提出状況</h4>
            {!tStatus ? (
              <div>読み込み中...</div>
            ) : (
              <div>
                <div style={{ marginBottom: 8 }}>対象日: {tStatus.date}</div>
                <div style={{ marginBottom: 8 }}>
                  合計 {tStatus.total_students} / 提出 {tStatus.submitted} / 未提出 {tStatus.not_submitted}
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 30 }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'center' }}>生徒</th>
                      <th style={{ textAlign: 'center' }}>提出</th>
                      <th style={{ textAlign: 'center' }}>既読</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tStatus.students.map(s => (
                      <tr key={s.id}>
                        <td style={{ textAlign: 'center' }}>{s.username}</td>
                        <td style={{ textAlign: 'center' }}>{s.submitted ? '済' : '未'}</td>
                        <td style={{ textAlign: 'center' }}>{s.is_read ? '済' : '未'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div style={{ marginTop: 30 }}>
            <h4>担任: クラスのエントリ一覧（既読付与）</h4>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>ID</th>
                  <th style={{ textAlign: 'left', textIndent: 'calc(2ch)', whiteSpace: 'nowrap' }}>対象日</th>
                  <th style={{ textAlign: 'left' }}>既読</th>
                  <th style={{ textAlign: 'center' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {tEntries.map(e => (
                  <tr key={e.id}>
                    <td>{e.id}</td>
                    <td>{e.entry_date}</td>
                    <td>{e.is_read ? '済' : '未'}</td>
                    <td style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                      {[1,2,3].map(stamp => (
                        <button key={stamp} onClick={async () => {
                          await fetch(`${API_BASE}/api/teacher/entries/${e.id}/read`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            credentials: 'include',
                            body: JSON.stringify({ stamp_type: stamp })
                          })
                          // 再取得
                          const [st, le] = await Promise.all([
                            fetch(`${API_BASE}/api/teacher/submission-status`, { credentials: 'include' }),
                            fetch(`${API_BASE}/api/teacher/entries`, { credentials: 'include' })
                          ])
                          if (st.ok) setTStatus(await st.json())
                          if (le.ok) setTEntries(await le.json())
                        }} disabled={e.is_read}>
                          スタンプ{stamp}
                        </button>
                      ))}
                    </td>
                  </tr>
                ))}
                {tEntries.length === 0 && (
                  <tr><td colSpan={4}>データがありません</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: 30 }}>
            <h4>担任: 直近7日 提出数</h4>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'center' }}>日付</th>
                  <th style={{ textAlign: 'center' }}>提出数</th>
                  <th style={{ textAlign: 'center' }}>可視化</th>
                </tr>
              </thead>
              <tbody>
                {tWeekly.map(w => (
                  <tr key={w.date}>
                    <td>{w.date}</td>
                    <td>{w.submitted}</td>
                    <td>
                      <div style={{ background: '#eee', height: 8, maxWidth: 300 }}>
                        <div style={{ background: '#3b82f6', height: 8, width: `${Math.min(100, w.submitted * 10)}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
                {tWeekly.length === 0 && (
                  <tr><td colSpan={3}>データがありません</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {effectiveRole === 'admin' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div>
            <h4>管理者: ユーザー作成</h4>
            <div style={{ display: 'grid', gap: 8, maxWidth: 520 }}>
              <input placeholder="username" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} />
              <input placeholder="password" type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
              <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                <option value="student">student</option>
                <option value="teacher">teacher</option>
                <option value="admin">admin</option>
              </select>
              <input placeholder="grade (option)" value={newUser.grade} onChange={(e) => setNewUser({ ...newUser, grade: e.target.value })} />
              <input placeholder="class_number (option)" value={newUser.class_number} onChange={(e) => setNewUser({ ...newUser, class_number: e.target.value })} />
              <button onClick={async () => {
                const res = await fetch(`${API_BASE}/api/admin/users`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  credentials: 'include',
                  body: JSON.stringify({
                    username: newUser.username,
                    password: newUser.password,
                    role: newUser.role,
                    grade: newUser.grade ? Number(newUser.grade) : null,
                    class_number: newUser.class_number ? Number(newUser.class_number) : null,
                  })
                })
                if (res.ok) {
                  setNewUser({ username: '', password: '', role: 'student', grade: '', class_number: '' })
                  const list = await fetch(`${API_BASE}/api/admin/users`, { credentials: 'include' })
                  if (list.ok) setUsers(await list.json())
                }
              }}>作成</button>
            </div>
          </div>
          <div>
            <h4>ユーザー一覧/更新</h4>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th>ID</th><th>username</th><th>role</th><th>grade</th><th>class</th><th>操作</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td>{u.id}</td>
                    <td>{u.username}</td>
                    <td>{u.role}</td>
                    <td>{u.grade ?? ''}</td>
                    <td>{u.class_number ?? ''}</td>
                    <td>
                      <button onClick={async () => {
                        const role = prompt('new role (student/teacher/admin)', u.role) || u.role
                        const grade = prompt('grade', String(u.grade ?? ''))
                        const class_number = prompt('class_number', String(u.class_number ?? ''))
                        await fetch(`${API_BASE}/api/admin/users/${u.id}`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'include',
                          body: JSON.stringify({
                            role,
                            grade: grade ? Number(grade) : null,
                            class_number: class_number ? Number(class_number) : null,
                          })
                        })
                        const list = await fetch(`${API_BASE}/api/admin/users`, { credentials: 'include' })
                        if (list.ok) setUsers(await list.json())
                      }}>編集</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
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
