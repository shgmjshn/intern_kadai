import React, { useState } from 'react'

type Entry = { id: number; entry_date: string; submit_date: string; is_read: boolean }

type Props = {
  meUsername: string
  entries: Entry[]
  setEntries: React.Dispatch<React.SetStateAction<Entry[]>>
  openEntry: (view: {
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

export default function StudentView({ meUsername, entries, setEntries, openEntry }: Props) {
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [healthScore, setHealthScore] = useState(5)
  const [mentalScore, setMentalScore] = useState(5)
  const [reflection, setReflection] = useState('')
  const [notice, setNotice] = useState('')
  const [sHistDate, setSHistDate] = useState('')
  const [sHistAppliedDate, setSHistAppliedDate] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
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
              setHealthScore(5); setMentalScore(5); setNotice(''); setReflection('')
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
                        openEntry({
                          id: e.id,
                          username: meUsername,
                          entry_date: data.entry_date,
                          submit_date: data.submit_date,
                          health_status: data.health_status,
                          mental_status: data.mental_status,
                          reflection: data.reflection,
                          stamp_type: data.stamp_type ?? null,
                          comments: data.comments ?? []
                        })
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
  )
}


