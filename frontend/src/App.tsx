import { useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import './App.css'
import stampGood from './assets/インターン　スタンプ　よかった.png'
import stampNormal from './assets/インターン　いいねスタンプ　通常通り.png'
import stampConcern from './assets/インターン　いいねスタンプ　大丈夫？.png'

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
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [healthScore, setHealthScore] = useState(5)
  const [mentalScore, setMentalScore] = useState(5)
  const [reflection, setReflection] = useState('')
  const [notice, setNotice] = useState('')
  const [sHistDate, setSHistDate] = useState('')
  const [sHistAppliedDate, setSHistAppliedDate] = useState('')
  // demo view switcher (表示ロールを手動切替)
  const [viewAsRole, setViewAsRole] = useState<Me['role'] | ''>('')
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
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'student', grade: '', class_number: '' })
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
      const url = tDate ? `${API_BASE}/api/teacher/submission-status/${tDate}` : `${API_BASE}/api/teacher/submission-status`
      void fetch(url, { credentials: 'include' })
        .then(async (r) => (r.ok ? r.json() : null))
        .then(setTStatus)
        .catch(() => setTStatus(null))
      // 既読付与一覧（初期ロードも対象日で取得）
      void fetch(`${API_BASE}/api/teacher/entries?date=${tDate}`, { credentials: 'include' })
        .then(async (r) => (r.ok ? r.json() : []))
        .then(setTEntries)
        .catch(() => setTEntries([]))
      void fetch(`${API_BASE}/api/teacher/stats/weekly`, { credentials: 'include' })
        .then(async (r) => (r.ok ? r.json() : []))
        .then(setTWeekly)
        .catch(() => setTWeekly([]))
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
  }, [effectiveRole, tDate, adminRoleFilter, adminGradeFilter, adminClassFilter])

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
            <div style={{ margin: '4px 0 8px', color: '#555' }}>提出期限: 明日9:00</div>
            <div style={{ display: 'grid', gap: 8, maxWidth: 520 }}>
              <label style={{ display: 'grid', gridTemplateColumns: 'calc(7em - 30px) 1fr', alignItems: 'center', columnGap: 8 }}>
                <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>記録日：</span>
                <input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} style={{ width: 'calc(100% - 100px)' }} />
              </label>
              <label style={{ display: 'grid', gridTemplateColumns: 'calc(7em - 30px) 1fr', alignItems: 'center', columnGap: 8 }}>
                <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>体調：</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <input type="range" min={1} max={10} step={1} value={healthScore} onChange={(e) => setHealthScore(Number(e.target.value))} />
                  <span style={{ minWidth: 24, textAlign: 'right' }}>{healthScore}</span>
                </div>
              </label>
              <label style={{ display: 'grid', gridTemplateColumns: 'calc(7em - 30px) 1fr', alignItems: 'center', columnGap: 8 }}>
                <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>精神状態：</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <input type="range" min={1} max={10} step={1} value={mentalScore} onChange={(e) => setMentalScore(Number(e.target.value))} />
                  <span style={{ minWidth: 24, textAlign: 'right' }}>{mentalScore}</span>
                </div>
              </label>
              <label style={{ display: 'grid', gridTemplateColumns: 'calc(7em - 30px) 1fr', alignItems: 'center', columnGap: 8 }}>
                <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>連絡事項：</span>
                <textarea value={notice} onChange={(e) => setNotice(e.target.value)} rows={3} placeholder="欠席・遅刻・忘れ物・家庭からの連絡、その他体調についてなど" />
              </label>
              <label style={{ display: 'grid', gridTemplateColumns: 'calc(7em - 30px) 1fr', alignItems: 'center', columnGap: 8 }}>
                <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <span style={{ display: 'inline-block', transform: 'translateX(-1em)' }}>一日の</span><br/>
                  <span style={{ display: 'inline-block' }}>振り返り
                    <span style={{ display: 'inline-block', transform: 'translateY(-0.5em)' }}>：</span>
                  </span>
                </span>
                <textarea value={reflection} onChange={(e) => setReflection(e.target.value)} rows={4} placeholder="例）今日の○○の授業では、△△がわかった。" />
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
                      health_status: String(healthScore),
                      mental_status: String(mentalScore),
                      reflection: reflection || null,
                      notice: notice || null,
                    })
                  })
                  if (!res.ok) throw new Error('提出に失敗しました')
                  // フォームクリア
                  setHealthScore(5); setMentalScore(5); setNotice(''); setReflection('')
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '8px 0 12px' }}>
              <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                対象日
                <input type="date" value={sHistDate} onChange={(e) => setSHistDate(e.target.value)} />
              </label>
              <button onClick={() => setSHistAppliedDate(sHistDate)}>表示</button>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', textIndent: 'calc(3ch + 10px)', whiteSpace: 'nowrap' }}>対象日</th>
                  <th style={{ textAlign: 'left', textIndent: 'calc(3ch + 10px)', whiteSpace: 'nowrap' }}>提出日</th>
                  <th style={{ textAlign: 'left' }}>既読</th>
                </tr>
              </thead>
              <tbody>
                {(sHistAppliedDate ? entries.filter(e => e.entry_date === sHistAppliedDate) : []).map(e => (
                  <tr key={e.id}>
                    <td>{e.entry_date}</td>
                    <td>{e.submit_date}</td>
                    <td>
                      {e.is_read ? (
                        <div style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                          <span>済</span>
                          <button onClick={async () => {
                            const res = await fetch(`${API_BASE}/api/entries/${e.id}`, { credentials: 'include' })
                            if (!res.ok) return
                            const data = await res.json()
                            setViewEntry({
                              id: e.id,
                              username: me?.username,
                              entry_date: data.entry_date,
                              submit_date: data.submit_date,
                              health_status: data.health_status,
                              mental_status: data.mental_status,
                              reflection: data.reflection,
                              stamp_type: data.stamp_type ?? null,
                              comments: data.comments ?? []
                            })
                            setCommentDraft('')
                            setCommentMsg(null)
                          }}>閲覧</button>
                        </div>
                      ) : '未'}
                    </td>
                  </tr>
                ))}
                {(sHistAppliedDate ? entries.filter(e => e.entry_date === sHistAppliedDate) : []).length === 0 && (
                  <tr><td colSpan={3}>{sHistAppliedDate ? '該当する履歴はありません' : '日付を選択してください'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {viewEntry && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 9999 }}>
          <div style={{ background: '#fff', color: '#111', padding: 16, borderRadius: 8, width: 'min(640px, 90vw)', boxShadow: '0 10px 30px rgba(0,0,0,0.4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h4 style={{ margin: 0 }}>提出内容の閲覧</h4>
              <button onClick={() => setViewEntry(null)}>閉じる</button>
            </div>
            <div style={{ display: 'grid', rowGap: 8 }}>
              <div><strong>生徒</strong>: {viewEntry.username ?? ''}</div>
              <div><strong>対象日</strong>: {viewEntry.entry_date ?? ''}</div>
              <div><strong>提出日</strong>: {viewEntry.submit_date ?? ''}</div>
              <div><strong>体調(1-10)</strong>: {viewEntry.health_status ?? ''}</div>
              <div><strong>精神状態(1-10)</strong>: {viewEntry.mental_status ?? ''}</div>
              <div>
                <strong>振り返り</strong>:
                <div style={{ whiteSpace: 'pre-wrap', background: '#f3f4f6', padding: 8, borderRadius: 4, marginTop: 4 }}>
                  {viewEntry.reflection ?? ''}
                </div>
              </div>
              
              <div style={{ marginTop: 8 }}>
                <strong>担任コメント</strong>:
                {/* コメント一覧（読み取り専用） */}
                <div style={{ marginTop: 6, display: 'grid', gap: 6 }}>
                  {(viewEntry?.comments && viewEntry.comments.length > 0) ? (
                    viewEntry.comments.map((c, idx) => (
                      <div key={idx} style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 4, padding: 8 }}>
                        <div style={{ fontSize: 12, color: '#374151', marginBottom: 4 }}>
                          {(c.teacher_name ?? '担任')} / {new Date(c.created_at).toLocaleString()}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{c.comment}</div>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: '#6b7280', fontSize: 13 }}>担任コメントはまだありません</div>
                  )}
                </div>
                {/* 学生など: スタンプ枠（右寄せ表示） */}
                {effectiveRole !== 'teacher' && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                    <div style={{ width: 120, height: 80, border: '2px solid #e5e7eb', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff' }}>
                      {viewEntry?.stamp_type ? (
                        <img src={stampImages[viewEntry.stamp_type]} alt={`スタンプ${viewEntry.stamp_type}`} style={{ maxWidth: '70%', maxHeight: '70%', objectFit: 'contain' }} />
                      ) : (
                        <span style={{ color: '#9ca3af' }}>未押印</span>
                      )}
                    </div>
                  </div>
                )}
                {/* 教師のみコメント入力可 + 右側にスタンプ枠 */}
                {effectiveRole === 'teacher' && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                      <textarea rows={3} value={commentDraft} onChange={(e) => setCommentDraft(e.target.value)} style={{ flex: 1, width: '100%', boxSizing: 'border-box' }} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', marginTop: 8, justifyContent: 'space-between', gap: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button onClick={async () => {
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
                            // 成功時は自動でモーダルを閉じ、入力をクリア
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
                        }} disabled={!commentDraft.trim()}>送信</button>
                        {commentMsg && <span style={{ color: '#111' }}>{commentMsg}</span>}
                      </div>
                      <div style={{ width: 120, height: 80, border: '2px solid #e5e7eb', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff' }}>
                        {viewEntry?.stamp_type ? (
                          <img src={stampImages[viewEntry.stamp_type]} alt={`スタンプ${viewEntry.stamp_type}`} style={{ maxWidth: '70%', maxHeight: '70%', objectFit: 'contain' }} />
                        ) : (
                          <span style={{ color: '#9ca3af' }}>未押印</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {effectiveRole === 'teacher' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div>
            <h4 style={{ marginTop: 30, marginBottom: 10 }}>担任: 当日の提出状況</h4>
            <div style={{ margin: '4px 0 8px' }}>
              <button onClick={() => { setViewEntry({
                id: 0,
                username: 'student1',
                entry_date: tStatus?.date ?? todayStr,
                submit_date: todayStr,
                health_status: '7',
                mental_status: '6',
                reflection: 'サンプルの振り返りテキストです。ここに生徒の記録内容が表示されます。'
              }); setCommentDraft(''); setCommentMsg(null); }}>閲覧画面プレビュー</button>
            </div>
            {!tStatus ? (
              <div>読み込み中...</div>
            ) : (
              <div>
                <div style={{ marginBottom: 8 }}>
                  <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                    対象日
                    <input type="date" value={tDate} onChange={(e) => setTDate(e.target.value)} />
                  </label>
                </div>
                <div style={{ marginBottom: 8 }}>
                  合計 {tStatus.total_students} / 提出 {tStatus.submitted} / 未提出 {tStatus.not_submitted}
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 30 }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'center', transform: 'translateX(10px)' }}>生徒</th>
                      <th style={{ textAlign: 'center', transform: 'translateX(-30px)' }}>提出</th>
                      <th style={{ textAlign: 'center', transform: 'translateX(-30px)' }}>既読</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tStatus.students.map(s => (
                      <tr key={s.id}>
                        <td style={{ textAlign: 'center', transform: 'translateX(10px)' }}>{s.username}</td>
                        <td style={{ textAlign: 'center', transform: 'translateX(-30px)' }}>
                          {s.submitted ? (
                            <div style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                              <span>済</span>
                              <button onClick={async () => {
                                const target = tEntries.find(e => e.user_id === s.id && e.entry_date === tStatus.date)
                                if (!target) return
                                const res = await fetch(`${API_BASE}/api/teacher/entries/${target.id}`, { credentials: 'include' })
                                if (!res.ok) return
                          const data = await res.json()
                                setViewEntry({
                                  id: target.id,
                                  username: s.username,
                                  entry_date: data.entry_date ?? data.date ?? tStatus.date,
                                  submit_date: data.submit_date ?? data.submitted_at ?? undefined,
                                  health_status: data.health_status ?? null,
                                  mental_status: data.mental_status ?? null,
                            reflection: data.reflection ?? null,
                            stamp_type: data.stamp_type ?? null,
                            comments: data.comments ?? []
                                })
                                setCommentDraft('')
                                setCommentMsg(null)
                              }}>閲覧</button>
                            </div>
                          ) : '未'}
                        </td>
                        <td style={{ textAlign: 'center', transform: 'translateX(-30px)' }}>{s.is_read ? '済' : '未'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div style={{ marginTop: 30 }}>
            <h4>担任: クラスのエントリ一覧（既読付与）</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '8px 0 12px' }}>
              <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', transform: 'translateX(50px)' }}>
                対象日
                <input type="date" value={tDate} onChange={(e) => setTDate(e.target.value)} />
              </label>
              <button style={{ marginLeft: 70 }} onClick={async () => {
                const qs = new URLSearchParams()
                if (tDate) qs.set('date', tDate)
                const url = `${API_BASE}/api/teacher/entries${qs.toString() ? `?${qs.toString()}` : ''}`
                const r = await fetch(url, { credentials: 'include' })
                if (r.ok) setTEntries(await r.json())
              }}>表示</button>
            </div>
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
                    <td style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center' }}>
                      <div style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                        {[1,2,3].map((n) => (
                          <button
                            key={n}
                            onClick={() => !e.is_read && setStampSelections(prev => ({ ...prev, [e.id]: n }))}
                            disabled={e.is_read}
                            style={{
                              padding: 4,
                              borderRadius: 6,
                              border: (stampSelections[e.id] ?? 1) === n ? '2px solid #2563eb' : '1px solid #e5e7eb',
                              background: '#fff'
                            }}
                            title={`スタンプ${n}`}
                          >
                            <img src={stampImages[n]} alt={`スタンプ${n}`} style={{ width: 36, height: 36, objectFit: 'contain' }} />
                          </button>
                        ))}
                        <button onClick={async () => {
                          const stamp = stampSelections[e.id] ?? 1
                          await fetch(`${API_BASE}/api/teacher/entries/${e.id}/read`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            credentials: 'include',
                            body: JSON.stringify({ stamp_type: stamp })
                          })
                          const [st, le] = await Promise.all([
                            fetch(`${API_BASE}/api/teacher/submission-status`, { credentials: 'include' }),
                            fetch(`${API_BASE}/api/teacher/entries`, { credentials: 'include' })
                          ])
                          if (st.ok) setTStatus(await st.json())
                          if (le.ok) setTEntries(await le.json())
                        }} disabled={e.is_read}>付与</button>
                      </div>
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '8px 0 12px' }}>
              <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                ロール
                <select value={adminRoleFilter} onChange={(e) => setAdminRoleFilter(e.target.value as 'all'|'student'|'teacher'|'admin')}>
                  <option value="all">すべて</option>
                  <option value="admin">admin</option>
                  <option value="teacher">teacher</option>
                  <option value="student">student</option>
                </select>
              </label>
              <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                学年
                <select value={adminGradeFilter} onChange={(e) => setAdminGradeFilter(e.target.value)}>
                  <option value="">未選択</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                </select>
              </label>
              <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                クラス
                <select value={adminClassFilter} onChange={(e) => setAdminClassFilter(e.target.value)}>
                  <option value="">未選択</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                </select>
              </label>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th>ID</th><th>username</th><th>role</th><th>grade</th><th>class</th><th>操作</th>
                </tr>
              </thead>
              <tbody>
                {([...users]
                  // 絞り込み
                  .filter(u => {
                    if (adminRoleFilter !== 'all' && u.role !== adminRoleFilter) return false
                    if (adminRoleFilter === 'student') {
                      if (adminGradeFilter && String(u.grade ?? '') !== adminGradeFilter) return false
                      if (adminClassFilter && String(u.class_number ?? '') !== adminClassFilter) return false
                    }
                    if (adminGradeFilter && u.role === 'student' && String(u.grade ?? '') !== adminGradeFilter) return false
                    if (adminClassFilter && u.role === 'student' && String(u.class_number ?? '') !== adminClassFilter) return false
                    return true
                  })
                  // ソート
                  .sort((a, b) => {
                  const rank = (r: string) => (r === 'admin' ? 0 : r === 'teacher' ? 1 : r === 'student' ? 2 : 9)
                  const ar = rank(a.role)
                  const br = rank(b.role)
                  if (ar !== br) return ar - br
                  // 学生同士は 学年→クラス→ユーザー名
                  if (a.role === 'student' && b.role === 'student') {
                    const ag = a.grade ?? 9999
                    const bg = b.grade ?? 9999
                    if (ag !== bg) return ag - bg
                    const ac = a.class_number ?? 9999
                    const bc = b.class_number ?? 9999
                    if (ac !== bc) return ac - bc
                    return (a.username || '').localeCompare(b.username || '')
                  }
                  // それ以外はユーザー名で
                  return (a.username || '').localeCompare(b.username || '')
                })).map(u => (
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
