
type CommentItem = { comment: string; created_at: string; teacher_name?: string | null }

type ViewEntry = {
  id: number
  username?: string
  entry_date?: string
  submit_date?: string
  health_status?: string | null
  mental_status?: string | null
  reflection?: string | null
  stamp_type?: number | null
  comments?: Array<CommentItem>
}

type Props = {
  viewEntry: ViewEntry
  isTeacher: boolean
  stampImages: Record<number, string>
  commentDraft: string
  onChangeCommentDraft: (v: string) => void
  onClose: () => void
  onSend: () => Promise<void>
  commentMsg: string | null
}

export default function EntryModal({ viewEntry, isTeacher, stampImages, commentDraft, onChangeCommentDraft, onClose, onSend, commentMsg }: Props) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 9999 }}>
      <div style={{ background: '#fff', color: '#111', padding: 16, borderRadius: 8, width: 'min(640px, 90vw)', boxShadow: '0 10px 30px rgba(0,0,0,0.4)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h4 style={{ margin: 0 }}>提出内容の閲覧</h4>
          <button onClick={onClose}>閉じる</button>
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
            {!isTeacher && (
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
            {isTeacher && (
              <div style={{ marginTop: 8 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <textarea rows={3} value={commentDraft} onChange={(e) => onChangeCommentDraft(e.target.value)} style={{ flex: 1, width: '100%', boxSizing: 'border-box' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', marginTop: 8, justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button onClick={onSend} disabled={!commentDraft.trim()}>送信</button>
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
  )
}


