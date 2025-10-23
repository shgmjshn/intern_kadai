import React from 'react'

type StudentRow = { id: number; username: string; submitted: boolean; is_read: boolean }
type Status = { date: string; total_students: number; submitted: number; not_submitted: number; students: Array<StudentRow> }
type EntryRow = { id: number; user_id: number; entry_date: string; is_read: boolean }
type Weekly = { date: string; submitted: number }

type Props = {
  tStatus: Status | null
  tDate: string
  setTDate: (v: string) => void
  tEntries: EntryRow[]
  setTEntries: React.Dispatch<React.SetStateAction<EntryRow[]>>
  tWeekly: Weekly[]
  stampImages: Record<number, string>
  stampSelections: Record<number, number>
  setStampSelections: React.Dispatch<React.SetStateAction<Record<number, number>>>
  todayStr: string
  refreshStatus: () => Promise<void>
  authDisabled?: boolean
  openEntry: (ve: {
    id: number
    username?: string
    entry_date?: string
    submit_date?: string
    health_status?: string | null
    mental_status?: string | null
    reflection?: string | null
    stamp_type?: number | null
    comments?: Array<{ comment: string; created_at: string; teacher_name?: string | null }>
  }) => void
}

const API_BASE = ''

export default function TeacherView({ tStatus, tDate, setTDate, tEntries, setTEntries, tWeekly, stampImages, stampSelections, setStampSelections, todayStr, refreshStatus, authDisabled, openEntry }: Props) {
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div>
        <h4 style={{ marginTop: 30, marginBottom: 10 }}>担任: 当日の提出状況</h4>
        {authDisabled && (
          <div style={{ margin: '4px 0 8px' }}>
            <button onClick={() => { openEntry({
              id: 0,
              username: 'student1',
              entry_date: tStatus?.date ?? todayStr,
              submit_date: todayStr,
              health_status: '7',
              mental_status: '6',
              reflection: 'サンプルの振り返りテキストです。ここに生徒の記録内容が表示されます。'
            }) }}>閲覧画面プレビュー</button>
          </div>
        )}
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
                            openEntry({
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
                      await refreshStatus()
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
  )
}


