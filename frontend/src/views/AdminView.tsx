import React from 'react'

type User = { id: number; username: string; role: string; grade?: number | null; class_number?: number | null }

type Props = {
  users: User[]
  setUsers: React.Dispatch<React.SetStateAction<User[]>>
  newUser: { username: string; password: string; role: 'student'|'teacher'|'admin'; grade: string; class_number: string }
  setNewUser: React.Dispatch<React.SetStateAction<{ username: string; password: string; role: 'student'|'teacher'|'admin'; grade: string; class_number: string }>>
  adminRoleFilter: 'all'|'student'|'teacher'|'admin'
  setAdminRoleFilter: (v: 'all'|'student'|'teacher'|'admin') => void
  adminGradeFilter: string
  setAdminGradeFilter: (v: string) => void
  adminClassFilter: string
  setAdminClassFilter: (v: string) => void
}

const API_BASE = ''

export default function AdminView({ users, setUsers, newUser, setNewUser, adminRoleFilter, setAdminRoleFilter, adminGradeFilter, setAdminGradeFilter, adminClassFilter, setAdminClassFilter }: Props) {
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div>
        <h4>管理者: ユーザー作成</h4>
        <div style={{ display: 'grid', gap: 8, maxWidth: 520 }}>
          <input placeholder="username" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} />
          <input placeholder="password" type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
          <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as 'student'|'teacher'|'admin' })}>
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
              .sort((a, b) => {
                const rank = (r: string) => (r === 'admin' ? 0 : r === 'teacher' ? 1 : r === 'student' ? 2 : 9)
                const ar = rank(a.role)
                const br = rank(b.role)
                if (ar !== br) return ar - br
                if (a.role === 'student' && b.role === 'student') {
                  const ag = a.grade ?? 9999
                  const bg = b.grade ?? 9999
                  if (ag !== bg) return ag - bg
                  const ac = a.class_number ?? 9999
                  const bc = b.class_number ?? 9999
                  if (ac !== bc) return ac - bc
                  return (a.username || '').localeCompare(b.username || '')
                }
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
  )
}


